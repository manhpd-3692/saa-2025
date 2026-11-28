//go:build integration

package campaign_test

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"testing"

	"github.com/google/uuid"

	"github.com/manhpd-3692/saa-2025/backend/internal/campaign"
	"github.com/manhpd-3692/saa-2025/backend/internal/db"
	"github.com/manhpd-3692/saa-2025/backend/internal/gamification"
	"github.com/manhpd-3692/saa-2025/backend/internal/testkit"
)

// Every fixture window lies in 2005, so no campaign written here is ever the
// active one another package's hearts would pick up while the suites run
// side by side; the author's cleanup removes the rows (testkit.deleteSunner).

func request(name, startsAt, endsAt string, multiplier *int) campaign.Request {
	raw := func(v any) json.RawMessage {
		b, _ := json.Marshal(v)
		return b
	}
	req := campaign.Request{Name: raw(name), StartsAt: raw(startsAt), EndsAt: raw(endsAt)}
	if multiplier != nil {
		req.Multiplier = raw(*multiplier)
	}
	return req
}

func intPtr(n int) *int { return &n }

func setup(t *testing.T) (*testkit.TestDatabase, *campaign.Service, uuid.UUID) {
	t.Helper()
	tdb := testkit.OpenTestDatabase(t)
	admin := tdb.CreateSunner(t, testkit.SunnerSpec{Admin: true})
	return tdb, campaign.NewService(db.New(tdb.App)), admin
}

// SC-006 / BR-007: "23/03/2005 10:00" typed in Vietnam is stored as 03:00 UTC;
// an omitted multiplier is stored as 2 and the caller is the author (BR-003, BR-006).
func TestCreateStoresTheTypedVietnamTimeAsAnInstant(t *testing.T) {
	tdb, svc, admin := setup(t)
	ctx := context.Background()
	created, err := svc.Create(ctx, admin, request("  Instant check  ", "2005-03-23T10:00", "2005-03-24T00:00", nil))
	if err != nil {
		t.Fatal(err)
	}
	var starts, ends, name string
	var multiplier int
	var author uuid.UUID
	err = tdb.Owner.QueryRow(ctx, `
		select to_char(starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI'), to_char(ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI'),
			name, multiplier, created_by
		from public.campaigns where id = $1`, created.ID).Scan(&starts, &ends, &name, &multiplier, &author)
	if err != nil {
		t.Fatal(err)
	}
	if starts != "2005-03-23T03:00" || ends != "2005-03-23T17:00" || name != "Instant check" || multiplier != 2 || author != admin {
		t.Fatalf("stored %s .. %s %q x%d by %s; want 2005-03-23T03:00 .. 2005-03-23T17:00 \"Instant check\" x2 by %s",
			starts, ends, name, multiplier, author, admin)
	}
}

// SC-006 / RISK-03 / BR-007: F008's lookup counts a campaign from its start up
// to, not including, its end. now() is fixed for a transaction, so windows that
// end or start exactly at now() sit on the boundary; the transaction is rolled
// back, so no other suite ever sees them.
func TestHeartLookupIncludesTheStartAndExcludesTheEnd(t *testing.T) {
	tdb, _, admin := setup(t)
	ctx := context.Background()
	tx, err := tdb.App.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	insert := func(name, window string) uuid.UUID {
		var id uuid.UUID
		if err := tx.QueryRow(ctx, `insert into public.campaigns (name, starts_at, ends_at, multiplier, created_by)
			values ($1, `+window+`, 10, $2) returning id`, name, admin).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	q := db.New(tx)

	ended := insert("Boundary ended", "now() - interval '1 hour', now()")
	got, err := gamification.LookupActiveCampaign(ctx, q)
	if err != nil {
		t.Fatal(err)
	}
	if got != nil && got.ID == ended {
		t.Fatalf("a campaign whose end is now() is still active: the end must be exclusive")
	}

	starting := insert("Boundary starting", "now(), now() + interval '1 hour'")
	weight, err := gamification.DBCampaignReader{}.HeartWeight(ctx, q)
	if err != nil {
		t.Fatal(err)
	}
	if weight.Weight != 10 || weight.CampaignID == nil || *weight.CampaignID != starting {
		t.Fatalf("heart weight at the start instant = %+v, want x10 from the campaign starting now (start inclusive)", weight)
	}
}

// SC-001 / D006 / BR-004: newest start first; overlapping windows are both stored.
func TestListIsNewestStartFirstAndKeepsOverlaps(t *testing.T) {
	_, svc, admin := setup(t)
	ctx := context.Background()
	var ids []uuid.UUID
	for _, r := range []campaign.Request{
		request("Order middle", "2005-04-10T10:00", "2005-04-20T10:00", intPtr(2)),
		request("Order newest overlap", "2005-04-15T10:00", "2005-04-25T10:00", intPtr(3)),
		request("Order oldest", "2005-04-01T10:00", "2005-04-02T10:00", intPtr(10)),
	} {
		c, err := svc.Create(ctx, admin, r)
		if err != nil {
			t.Fatal(err)
		}
		ids = append(ids, c.ID)
	}
	all, err := svc.List(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var mine []uuid.UUID
	for _, c := range all {
		if slices.Contains(ids, c.ID) {
			mine = append(mine, c.ID)
		}
	}
	if want := []uuid.UUID{ids[1], ids[0], ids[2]}; !slices.Equal(mine, want) {
		t.Fatalf("list order = %v, want newest start first %v", mine, want)
	}
}

// SC-005 / BR-005 / X04 (F010 BR-008): a heart given under an x2 campaign keeps
// weight 2 when the campaign is edited and when it is deleted (its link becomes
// null), so the receiver's weighted total never changes. SC-007: the deleted id
// then answers not found to both edit and delete.
func TestEditAndDeleteKeepTheWeightOfHeartsAlreadyGiven(t *testing.T) {
	tdb, svc, admin := setup(t)
	ctx := context.Background()
	sender := tdb.CreateSunner(t, testkit.SunnerSpec{})
	receiver := tdb.CreateSunner(t, testkit.SunnerSpec{})
	voter := tdb.CreateSunner(t, testkit.SunnerSpec{})
	kudo := tdb.CreateKudo(t, testkit.KudoSpec{Sender: sender, Receiver: receiver})
	x2, err := svc.Create(ctx, admin, request("Weight keeper x2", "2005-05-01T00:00", "2005-05-02T00:00", intPtr(2)))
	if err != nil {
		t.Fatal(err)
	}
	// The heart as HeartService stored it during the campaign (F008 G08).
	if _, err := tdb.Owner.Exec(ctx, `insert into public.hearts (kudo_id, user_id, weight, campaign_id) values ($1, $2, 2, $3)`,
		kudo, voter, x2.ID); err != nil {
		t.Fatal(err)
	}
	heart := func() (weight int, linked *uuid.UUID, receiverTotal int) {
		t.Helper()
		if err := tdb.Owner.QueryRow(ctx, `
			select h.weight, h.campaign_id,
				(select coalesce(sum(s.heart_total), 0)::int from public.kudo_heart_state s join public.kudos k on k.id = s.kudo_id where k.receiver_id = $2)
			from public.hearts h where h.kudo_id = $1 and h.user_id = $3`, kudo, receiver, voter).Scan(&weight, &linked, &receiverTotal); err != nil {
			t.Fatal(err)
		}
		return weight, linked, receiverTotal
	}

	if _, err := svc.Update(ctx, x2.ID, request("Weight keeper x5", "2005-05-01T00:00", "2005-05-03T00:00", intPtr(5))); err != nil {
		t.Fatal(err)
	}
	if w, link, total := heart(); w != 2 || link == nil || *link != x2.ID || total != 2 {
		t.Fatalf("after edit: weight %d, campaign %v, receiver total %d; want 2, %s, 2", w, link, total, x2.ID)
	}

	if err := svc.Delete(ctx, x2.ID); err != nil {
		t.Fatal(err)
	}
	if w, link, total := heart(); w != 2 || link != nil || total != 2 {
		t.Fatalf("after delete: weight %d, campaign %v, receiver total %d; want 2, null, 2", w, link, total)
	}

	if err := svc.Delete(ctx, x2.ID); !errors.Is(err, campaign.ErrCampaignNotFound) {
		t.Fatalf("second delete: %v, want ErrCampaignNotFound", err)
	}
	if _, err := svc.Update(ctx, x2.ID, request("Gone", "2005-05-01T00:00", "2005-05-02T00:00", intPtr(2))); !errors.Is(err, campaign.ErrCampaignNotFound) {
		t.Fatalf("edit after delete: %v, want ErrCampaignNotFound", err)
	}
}

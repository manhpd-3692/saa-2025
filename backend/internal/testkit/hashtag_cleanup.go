//go:build integration

package testkit

import (
	"context"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// DeleteHashtagsAtCleanup removes the named hashtags when the test ends, if no
// kudo uses them any more. For a tag a test moves its kudo away from (an edit):
// the Sunner cleanup only sees the tags its kudos still carry.
func (d *TestDatabase) DeleteHashtagsAtCleanup(t testing.TB, names ...string) {
	t.Helper()
	t.Cleanup(func() {
		ctx := context.Background()
		err := pgx.BeginFunc(ctx, d.Owner, func(tx pgx.Tx) error {
			return deleteOrphanHashtags(ctx, tx, `h.name = any($1::text[])`, names)
		})
		if err != nil {
			t.Errorf("testkit: delete hashtags %v: %v", names, err)
		}
	})
}

// deleteOrphanHashtags deletes the hashtags matching `match` (a fixed condition
// on alias h with one argument) that no kudo references, so integration runs
// leave no test tags in the shared local database: the compose hashtag list is
// alphabetical and the write-kudo e2e reads it (P10 carry-over 6). Tags still in
// use (a seeded tag, another test's kudo) stay. A test in another package that
// links one of these tags at the same moment makes the delete fail on the
// foreign key; that tag is then left to the other test's own cleanup.
func deleteOrphanHashtags(ctx context.Context, tx pgx.Tx, match string, arg any) error {
	if _, err := tx.Exec(ctx, `savepoint testkit_hashtags`); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `delete from public.hashtags h where `+match+`
		and not exists (select 1 from public.kudo_hashtags kh where kh.hashtag_id = h.id)`, arg)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23503" { // foreign_key_violation
		_, err = tx.Exec(ctx, `rollback to savepoint testkit_hashtags`)
	}
	return err
}

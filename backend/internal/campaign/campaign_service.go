package campaign

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/manhpd-3692/saa-2025/backend/internal/db"
	"github.com/manhpd-3692/saa-2025/backend/internal/dbx"
)

// ErrCampaignNotFound is an id with no row: never created, or deleted by
// another admin meanwhile (DEC-002).
var ErrCampaignNotFound = errors.New("campaign not found")

// Campaign is one row as the settings page reads it: instants in UTC
// (RFC 3339 in JSON); the page shows them in Asia/Ho_Chi_Minh (BR-007).
type Campaign struct {
	ID         uuid.UUID `json:"id"`
	Name       string    `json:"name"`
	StartsAt   time.Time `json:"startsAt"`
	EndsAt     time.Time `json:"endsAt"`
	Multiplier int32     `json:"multiplier"`
}

func fromRow(row db.Campaign) Campaign {
	return Campaign{ID: row.ID, Name: row.Name, StartsAt: row.StartsAt.UTC(), EndsAt: row.EndsAt.UTC(), Multiplier: row.Multiplier}
}

// Service is CampaignService (INT-001): Go validation in front of the sqlc
// queries. Each write is one statement, so it is its own transaction, under
// the 5 s request deadline (R23). Overlapping windows are stored as they are
// (BR-004): F008 applies the highest multiplier at heart time.
type Service struct {
	queries *db.Queries
}

// NewService wires the queries.
func NewService(queries *db.Queries) *Service { return &Service{queries: queries} }

// List is A1: every campaign, newest start first (D006, D009).
func (s *Service) List(ctx context.Context) ([]Campaign, error) {
	ctx, cancel := dbx.RequestContext(ctx)
	defer cancel()
	rows, err := s.queries.ListCampaigns(ctx)
	if err != nil {
		return nil, fmt.Errorf("list campaigns: %w", err)
	}
	out := make([]Campaign, 0, len(rows))
	for _, row := range rows {
		out = append(out, fromRow(row))
	}
	return out, nil
}

// Create is A2: validate (BR-001..003, BR-007), then insert with the verified
// caller as author. A *ValidationError means nothing was written.
func (s *Service) Create(ctx context.Context, adminID uuid.UUID, req Request) (Campaign, error) {
	in, err := validateRequest(req, true)
	if err != nil {
		return Campaign{}, err
	}
	ctx, cancel := dbx.RequestContext(ctx)
	defer cancel()
	row, err := s.queries.CreateCampaign(ctx, db.CreateCampaignParams{
		Name: in.Name, StartsAt: in.StartsAt, EndsAt: in.EndsAt, Multiplier: in.Multiplier, CreatedBy: adminID,
	})
	if err != nil {
		return Campaign{}, fmt.Errorf("create campaign: %w", err)
	}
	return fromRow(row), nil
}

// Update is A3: the same rules with all four values; last write wins (AD12).
// Hearts already given keep their stored weight (BR-005).
func (s *Service) Update(ctx context.Context, id uuid.UUID, req Request) (Campaign, error) {
	in, err := validateRequest(req, false)
	if err != nil {
		return Campaign{}, err
	}
	ctx, cancel := dbx.RequestContext(ctx)
	defer cancel()
	row, err := s.queries.UpdateCampaign(ctx, db.UpdateCampaignParams{
		Name: in.Name, StartsAt: in.StartsAt, EndsAt: in.EndsAt, Multiplier: in.Multiplier, ID: id,
	})
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return Campaign{}, ErrCampaignNotFound
	case err != nil:
		return Campaign{}, fmt.Errorf("update campaign: %w", err)
	}
	return fromRow(row), nil
}

// Delete is A4: the row goes; hearts that referenced it keep their weight and
// lose the link through the foreign key (X04, BR-005).
func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	ctx, cancel := dbx.RequestContext(ctx)
	defer cancel()
	n, err := s.queries.DeleteCampaign(ctx, id)
	switch {
	case err != nil:
		return fmt.Errorf("delete campaign: %w", err)
	case n == 0:
		return ErrCampaignNotFound
	}
	return nil
}

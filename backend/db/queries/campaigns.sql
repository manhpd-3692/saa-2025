-- name: ListCampaigns :many
-- F012 A1 (INT-001): every campaign, newest start first (D006); no paging (D009). Only F012
-- writes `campaigns`; F008 reads it at heart time (GetActiveCampaignWithMaxMultiplier).
SELECT *
FROM campaigns
ORDER BY starts_at DESC, id;

-- name: CreateCampaign :one
-- A2: one validated row; created_by is the verified caller (BR-006).
INSERT INTO campaigns (name, starts_at, ends_at, multiplier, created_by)
VALUES (@name, @starts_at, @ends_at, @multiplier, @created_by)
RETURNING *;

-- name: UpdateCampaign :one
-- A3: full values, last write wins (AD12); no row means it was deleted (DEC-002). Hearts already
-- given keep their stored weight (BR-005): this touches `campaigns` only.
UPDATE campaigns
SET name = @name, starts_at = @starts_at, ends_at = @ends_at, multiplier = @multiplier, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: DeleteCampaign :execrows
-- A4: the FK sets hearts.campaign_id to null and leaves hearts.weight alone (X04, BR-005).
DELETE FROM campaigns
WHERE id = $1;

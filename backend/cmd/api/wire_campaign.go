package main

import (
	"github.com/manhpd-3692/saa-2025/backend/internal/campaign"
)

// F012 admin campaign settings, all ADMIN (PROFILE + RequireAdmin, BR-006):
// 401 without a valid token, 403 for a user-role caller, before any query runs.
func init() {
	registerRoutes(func(mux routeMux, d apiDeps) {
		campaigns := campaign.NewService(d.Queries)
		mux.Handle("GET /api/v1/admin/campaigns", d.Routes.Admin(campaign.NewListHandler(campaigns)))
		mux.Handle("POST /api/v1/admin/campaigns", d.Routes.Admin(campaign.NewCreateHandler(campaigns)))
		mux.Handle("PATCH /api/v1/admin/campaigns/{id}", d.Routes.Admin(campaign.NewUpdateHandler(campaigns)))
		mux.Handle("DELETE /api/v1/admin/campaigns/{id}", d.Routes.Admin(campaign.NewDeleteHandler(campaigns)))
	})
}

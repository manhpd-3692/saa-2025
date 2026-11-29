package campaign

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"

	"github.com/google/uuid"

	"github.com/manhpd-3692/saa-2025/backend/internal/auth"
	"github.com/manhpd-3692/saa-2025/backend/internal/httpx"
)

// Error codes of the campaign endpoints.
const (
	CodeInvalidRequest   = "invalid_request"
	CodeValidationFailed = "validation_failed"
	CodeCampaignNotFound = "campaign_not_found"
)

// maxBodyBytes bounds a campaign body: a 100-character name and three short values.
const maxBodyBytes = 4 << 10

type validationEnvelope struct {
	Error validationDetail `json:"error"`
}

type validationDetail struct {
	Code    string       `json:"code"`
	Message string       `json:"message"`
	Fields  []FieldError `json:"fields"`
}

// adminCaller is the verified admin; the routes are ADMIN class, so a missing
// admin here means the handler was mounted outside that chain (BR-006).
func adminCaller(w http.ResponseWriter, r *http.Request) (auth.AuthContext, bool) {
	caller, ok := auth.FromContext(r.Context())
	if !ok || !caller.IsAdmin() {
		slog.ErrorContext(r.Context(), "campaign handler used outside the ADMIN chain", "path", r.URL.Path)
		httpx.WriteError(w, http.StatusForbidden, httpx.CodeForbidden, "Admin role required.")
		return auth.AuthContext{}, false
	}
	return caller, true
}

// pathCampaignID reads {id}; a malformed id is the same 404 as a missing one.
func pathCampaignID(w http.ResponseWriter, r *http.Request) (uuid.UUID, bool) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeNotFound(w)
		return uuid.Nil, false
	}
	return id, true
}

// decodeRequest reads exactly one JSON object. Anything that is not one object
// — not JSON, a second value or other text after it, or more than
// maxBodyBytes (kept 400 rather than 413: the whole family is "malformed
// request") — is 400 invalid_request; wrong value types inside the object are
// field errors (422) decided by validateRequest.
func decodeRequest(w http.ResponseWriter, r *http.Request) (Request, bool) {
	var req Request
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBodyBytes))
	if err := dec.Decode(&req); err != nil || dec.Decode(&struct{}{}) != io.EOF {
		httpx.WriteError(w, http.StatusBadRequest, CodeInvalidRequest, "Body must be one {name, startsAt, endsAt, multiplier} object.")
		return Request{}, false
	}
	return req, true
}

func writeNotFound(w http.ResponseWriter) {
	httpx.WriteError(w, http.StatusNotFound, CodeCampaignNotFound, "This campaign no longer exists.")
}

// writeServiceError maps a service failure: 422 with every refused field
// (FR-402), 404 for a deleted campaign (DEC-002), otherwise a logged 500.
func writeServiceError(w http.ResponseWriter, r *http.Request, action string, err error) {
	var invalid *ValidationError
	switch {
	case errors.As(err, &invalid):
		httpx.WriteJSON(w, http.StatusUnprocessableEntity, validationEnvelope{Error: validationDetail{
			Code: CodeValidationFailed, Message: "Some fields are missing or invalid.", Fields: invalid.Fields,
		}})
	case errors.Is(err, ErrCampaignNotFound):
		writeNotFound(w)
	default:
		httpx.LogRequestFailure(r, err, action, "path", r.URL.Path)
		httpx.WriteInternalError(w)
	}
}

// NewListHandler serves GET /api/v1/admin/campaigns (A1): every campaign,
// newest start first, as [{id, name, startsAt, endsAt, multiplier}].
func NewListHandler(s *Service) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, ok := adminCaller(w, r); !ok {
			return
		}
		campaigns, err := s.List(r.Context())
		if err != nil {
			writeServiceError(w, r, "list campaigns", err)
			return
		}
		httpx.WriteJSON(w, http.StatusOK, campaigns)
	})
}

// NewCreateHandler serves POST /api/v1/admin/campaigns (A2): 201 with the row.
func NewCreateHandler(s *Service) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		admin, ok := adminCaller(w, r)
		if !ok {
			return
		}
		req, ok := decodeRequest(w, r)
		if !ok {
			return
		}
		campaign, err := s.Create(r.Context(), admin.UserID, req)
		if err != nil {
			writeServiceError(w, r, "create campaign", err)
			return
		}
		httpx.WriteJSON(w, http.StatusCreated, campaign)
	})
}

// NewUpdateHandler serves PATCH /api/v1/admin/campaigns/{id} (A3): 200 with the row.
func NewUpdateHandler(s *Service) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, ok := adminCaller(w, r); !ok {
			return
		}
		id, ok := pathCampaignID(w, r)
		if !ok {
			return
		}
		req, ok := decodeRequest(w, r)
		if !ok {
			return
		}
		campaign, err := s.Update(r.Context(), id, req)
		if err != nil {
			writeServiceError(w, r, "update campaign", err)
			return
		}
		httpx.WriteJSON(w, http.StatusOK, campaign)
	})
}

// NewDeleteHandler serves DELETE /api/v1/admin/campaigns/{id} (A4): 204.
func NewDeleteHandler(s *Service) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, ok := adminCaller(w, r); !ok {
			return
		}
		id, ok := pathCampaignID(w, r)
		if !ok {
			return
		}
		if err := s.Delete(r.Context(), id); err != nil {
			writeServiceError(w, r, "delete campaign", err)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusNoContent)
	})
}

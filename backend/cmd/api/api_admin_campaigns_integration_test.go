//go:build integration

package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/manhpd-3692/saa-2025/backend/internal/testkit"
)

// Campaign windows here lie in 2005 (never active, see campaign_integration_test.go).
const campaignsPath = "/api/v1/admin/campaigns"

func campaignBody(name, startsAt, endsAt string, multiplier any) map[string]any {
	body := map[string]any{"name": name, "startsAt": startsAt, "endsAt": endsAt}
	if multiplier != nil {
		body["multiplier"] = multiplier
	}
	return body
}

// stored is `name|startsAt UTC|endsAt UTC|multiplier` of one campaign, or "" when it is gone.
func (h *apiHarness) storedCampaign(id string) string {
	h.t.Helper()
	return h.scalar(`select coalesce((select name || '|' || to_char(starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI') || '|' ||
		to_char(ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI') || '|' || multiplier from public.campaigns where id = $1::uuid), '')`, id)
}

// doRaw sends a body byte for byte (do() marshals, so it cannot send trailing or oversize JSON).
func (h *apiHarness) doRaw(method, path, token, body string) apiResponse {
	h.t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Origin", testOrigin)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	rec := httptest.NewRecorder()
	h.router.ServeHTTP(rec, req)
	return apiResponse{Status: rec.Code, Header: rec.Header(), Body: rec.Body.Bytes()}
}

func (h *apiHarness) createCampaign(token string, body map[string]any) map[string]any {
	h.t.Helper()
	res := h.do(http.MethodPost, campaignsPath, token, body)
	if res.Status != http.StatusCreated {
		h.t.Fatalf("POST %s = %d %s", campaignsPath, res.Status, res.Body)
	}
	return res.json(h.t)
}

// F012 SC-004 (safety-critical, BR-006, FR-601): all four endpoints answer 401
// without a valid token and 403 to a user-role Sunner, with no campaign data in
// the body, and nothing is created, changed or deleted.
func TestCampaignRoutesAuthorizationMatrix(t *testing.T) {
	h := newAPIHarness(t)
	_, adminToken := h.sunner(testkit.SunnerSpec{Admin: true})
	_, userToken := h.sunner(testkit.SunnerSpec{})
	id := h.createCampaign(adminToken, campaignBody("Matrix secret campaign", "2005-06-01T10:00", "2005-06-02T10:00", 3))["id"].(string)
	before := h.storedCampaign(id)

	edit := campaignBody("Matrix hijack", "2005-06-01T10:00", "2005-06-03T10:00", 9)
	calls := []struct {
		method, path string
		body         any
	}{
		{http.MethodGet, campaignsPath, nil},
		{http.MethodPost, campaignsPath, campaignBody("Matrix hijack", "2005-06-01T10:00", "2005-06-02T10:00", 9)},
		{http.MethodPatch, campaignsPath + "/" + id, edit},
		{http.MethodDelete, campaignsPath + "/" + id, nil},
	}
	for _, c := range calls {
		for _, token := range []string{"", "not-a-jwt"} {
			if res := h.do(c.method, c.path, token, c.body); res.Status != http.StatusUnauthorized {
				t.Errorf("%s %s with token %q: %d %s, want 401", c.method, c.path, token, res.Status, res.Body)
			}
		}
		res := h.do(c.method, c.path, userToken, c.body)
		if res.Status != http.StatusForbidden || res.errorCode(t) != "forbidden" {
			t.Errorf("%s %s as a user: %d %s, want 403 forbidden", c.method, c.path, res.Status, res.Body)
		}
		if strings.Contains(string(res.Body), "Matrix secret campaign") || strings.Contains(string(res.Body), id) {
			t.Errorf("%s %s as a user leaked campaign data: %s", c.method, c.path, res.Body)
		}
	}
	if after := h.storedCampaign(id); after != before {
		t.Fatalf("refused calls changed the campaign: %q -> %q", before, after)
	}
	if n := h.count(`select count(*)::int from public.campaigns where name = 'Matrix hijack'`); n != 0 {
		t.Fatalf("a refused create wrote %d row(s)", n)
	}
}

// F012 SC-002 (FR-402, FR-602, BR-001..BR-003, BR-007): hand-built bodies the
// form would never send are refused by Go with 422 and one field error each;
// nothing is created or changed. An omitted multiplier on create is stored as 2.
func TestCampaignValidationThroughTheRouter(t *testing.T) {
	h := newAPIHarness(t)
	_, adminToken := h.sunner(testkit.SunnerSpec{Admin: true})
	id := h.createCampaign(adminToken, campaignBody("Validation target", "2005-07-01T10:00", "2005-07-02T10:00", 4))["id"].(string)
	before := h.storedCampaign(id)

	cases := []struct {
		body        map[string]any
		field, code string
	}{
		{campaignBody("   ", "2005-07-01T10:00", "2005-07-02T10:00", 2), "name", "required"},
		{campaignBody(strings.Repeat("n", 101), "2005-07-01T10:00", "2005-07-02T10:00", 2), "name", "too_long"},
		{campaignBody("Validation bad", "2005-07-01T10:00", "2005-07-01T10:00", 2), "endsAt", "not_after_start"},
		{campaignBody("Validation bad", "2005-07-01T10:00", "2005-06-30T10:00", 2), "endsAt", "not_after_start"},
		{campaignBody("Validation bad", "2005-07-01 10:00", "2005-07-02T10:00", 2), "startsAt", "invalid"},
		{campaignBody("Validation bad", "2005-07-01T10:00", "", 2), "endsAt", "required"},
		{campaignBody("Validation bad", "2005-07-01T10:00", "2005-07-02T10:00", 1), "multiplier", "out_of_range"},
		{campaignBody("Validation bad", "2005-07-01T10:00", "2005-07-02T10:00", 11), "multiplier", "out_of_range"},
		{campaignBody("Validation bad", "2005-07-01T10:00", "2005-07-02T10:00", 2.5), "multiplier", "invalid"},
		{campaignBody("Validation bad", "2005-07-01T10:00", "2005-07-02T10:00", "x2"), "multiplier", "invalid"},
	}
	for _, c := range cases {
		for _, call := range []struct{ method, path string }{{http.MethodPost, campaignsPath}, {http.MethodPatch, campaignsPath + "/" + id}} {
			res := h.do(call.method, call.path, adminToken, c.body)
			var got struct {
				Error struct {
					Code   string `json:"code"`
					Fields []struct{ Field, Code string }
				} `json:"error"`
			}
			_ = json.Unmarshal(res.Body, &got)
			if res.Status != http.StatusUnprocessableEntity || got.Error.Code != "validation_failed" || len(got.Error.Fields) != 1 ||
				got.Error.Fields[0].Field != c.field || got.Error.Fields[0].Code != c.code {
				t.Errorf("%s %v: %d %s, want 422 with only %s/%s", call.method, c.body, res.Status, res.Body, c.field, c.code)
			}
		}
	}
	// Edit sends all four values: a missing multiplier is refused there (not defaulted).
	if res := h.do(http.MethodPatch, campaignsPath+"/"+id, adminToken, campaignBody("Validation bad", "2005-07-01T10:00", "2005-07-02T10:00", nil)); res.Status != http.StatusUnprocessableEntity {
		t.Errorf("PATCH without multiplier = %d %s, want 422", res.Status, res.Body)
	}
	if res := h.do(http.MethodPost, campaignsPath, adminToken, "not an object"); res.Status != http.StatusBadRequest || res.errorCode(t) != "invalid_request" {
		t.Errorf("POST with a malformed body = %d %s, want 400 invalid_request", res.Status, res.Body)
	}
	// Review W3: a wrong-typed value is a field error like a malformed one; trailing JSON after the
	// object and a body over 4 KiB are a malformed request (400) and write nothing.
	for raw, want := range map[string]string{
		`{"name":5,"startsAt":"2005-07-01T10:00","endsAt":"2005-07-02T10:00","multiplier":2}`:                    "422 name/invalid",
		`{"name":"Validation bad","startsAt":123,"endsAt":"2005-07-02T10:00","multiplier":2}`:                    "422 startsAt/invalid",
		`{"name":"Validation bad","startsAt":"2005-07-01T10:00","endsAt":false,"multiplier":2}`:                  "422 endsAt/invalid",
		`{"name":"Validation bad","startsAt":"2005-07-01T10:00","endsAt":"2005-07-02T10:00"} {"x":1}`:            "400 invalid_request",
		`{"name":"Validation bad","startsAt":"2005-07-01T10:00","endsAt":"2005-07-02T10:00"}` + " trail":         "400 invalid_request",
		`{"name":"` + strings.Repeat("n", 5000) + `","startsAt":"2005-07-01T10:00","endsAt":"2005-07-02T10:00"}`: "400 invalid_request",
	} {
		res := h.doRaw(http.MethodPost, campaignsPath, adminToken, raw)
		got := fmt.Sprintf("%d %s", res.Status, res.errorCode(t))
		if res.Status == http.StatusUnprocessableEntity {
			var body struct {
				Error struct {
					Fields []struct{ Field, Code string }
				} `json:"error"`
			}
			_ = json.Unmarshal(res.Body, &body)
			if len(body.Error.Fields) == 1 {
				got = fmt.Sprintf("422 %s/%s", body.Error.Fields[0].Field, body.Error.Fields[0].Code)
			}
		}
		if got != want {
			t.Errorf("POST %.60s… = %s (%s), want %s", raw, got, res.Body, want)
		}
	}
	if n := h.count(`select count(*)::int from public.campaigns where name = 'Validation bad' or name like 'nnnnnnnnnn%'`); n != 0 {
		t.Fatalf("refused creates wrote %d row(s)", n)
	}
	if after := h.storedCampaign(id); after != before {
		t.Fatalf("refused edits changed the campaign: %q -> %q", before, after)
	}

	defaulted := h.createCampaign(adminToken, campaignBody("Validation default", "2005-07-03T10:00", "2005-07-04T10:00", nil))
	if defaulted["multiplier"] != float64(2) {
		t.Fatalf("create without multiplier = %v, want multiplier 2", defaulted)
	}
}

// F012 SC-001/SC-003 API side and SC-007 (DEC-002): create answers the row with
// instants in UTC, the list carries it, edit replaces all four values, delete
// answers 204, and the deleted id is then 404 campaign_not_found for edit and
// delete alike (as is a malformed id).
func TestCampaignCrudThroughTheRouter(t *testing.T) {
	h := newAPIHarness(t)
	_, adminToken := h.sunner(testkit.SunnerSpec{Admin: true})
	created := h.createCampaign(adminToken, campaignBody("  Crud x2 heart  ", "2005-08-23T10:00", "2005-08-24T10:00", 2))
	id := created["id"].(string)
	if created["name"] != "Crud x2 heart" || created["startsAt"] != "2005-08-23T03:00:00Z" || created["endsAt"] != "2005-08-24T03:00:00Z" {
		t.Fatalf("created = %v", created)
	}

	list := h.do(http.MethodGet, campaignsPath, adminToken, nil)
	var rows []map[string]any
	if err := json.Unmarshal(list.Body, &rows); list.Status != http.StatusOK || err != nil {
		t.Fatalf("GET list = %d %s", list.Status, list.Body)
	}
	found := false
	for _, row := range rows {
		found = found || (row["id"] == id && row["multiplier"] == float64(2) && row["startsAt"] == "2005-08-23T03:00:00Z")
	}
	if !found {
		t.Fatalf("list does not carry the new campaign: %s", list.Body)
	}

	edited := h.do(http.MethodPatch, campaignsPath+"/"+id, adminToken, campaignBody("Crud x3 heart", "2005-08-23T10:00", "2005-08-25T10:00", 3))
	if edited.Status != http.StatusOK || h.storedCampaign(id) != "Crud x3 heart|2005-08-23T03:00|2005-08-25T03:00|3" {
		t.Fatalf("PATCH = %d %s; stored %q", edited.Status, edited.Body, h.storedCampaign(id))
	}

	if res := h.do(http.MethodDelete, campaignsPath+"/"+id, adminToken, nil); res.Status != http.StatusNoContent || h.storedCampaign(id) != "" {
		t.Fatalf("DELETE = %d %s; stored %q", res.Status, res.Body, h.storedCampaign(id))
	}
	for _, c := range []struct {
		method, path string
		body         any
	}{
		{http.MethodDelete, campaignsPath + "/" + id, nil},
		{http.MethodPatch, campaignsPath + "/" + id, campaignBody("Crud gone", "2005-08-23T10:00", "2005-08-25T10:00", 3)},
		{http.MethodDelete, campaignsPath + "/not-a-uuid", nil},
	} {
		if res := h.do(c.method, c.path, adminToken, c.body); res.Status != http.StatusNotFound || res.errorCode(t) != "campaign_not_found" {
			t.Errorf("%s %s = %d %s, want 404 campaign_not_found", c.method, c.path, res.Status, res.Body)
		}
	}
}

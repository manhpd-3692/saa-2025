package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

func TestResolveScenario(t *testing.T) {
	tests := map[string]struct {
		value, wantScenario, wantFile string
		wantErr                       bool
	}{
		"default":        {"", "live", "live.sql", false},
		"prelaunch":      {"prelaunch", "prelaunch", "prelaunch.sql", false},
		"after-ceremony": {" after-ceremony ", "after-ceremony", "after-ceremony.sql", false},
		"unknown":        {"production", "", "", true},
	}
	for name, tc := range tests {
		t.Run(name, func(t *testing.T) {
			scenario, file, err := resolveScenario(tc.value)
			if (err != nil) != tc.wantErr || scenario != tc.wantScenario || file != tc.wantFile {
				t.Fatalf("resolveScenario(%q) = %q, %q, %v", tc.value, scenario, file, err)
			}
		})
	}
}

// The seed overwrites Storage objects (the demo kudo images): only a local Storage API.
func TestLocalStorageRefusesNonLoopbackHosts(t *testing.T) {
	for _, raw := range []string{"http://127.0.0.1:54321", "http://localhost:54321/"} {
		if s, err := localStorage(raw, "key"); err != nil || s.base != strings.TrimRight(raw, "/")+"/storage/v1" {
			t.Errorf("localStorage(%q) = %+v, %v; want accepted", raw, s, err)
		}
	}
	for _, tc := range []struct{ url, key string }{
		{"https://abc.supabase.co", "key"},
		{"http://127.0.0.1:54321", ""},
		{"", "key"},
		{"not a url", "key"},
	} {
		if _, err := localStorage(tc.url, tc.key); err == nil {
			t.Errorf("localStorage(%q, %q) accepted", tc.url, tc.key)
		}
	}
}

// A redirect from the Storage API must not carry the service key to its target (P7 S-C):
// the upload fails on the 3xx and the target is never called.
func TestStoragePutDoesNotFollowRedirects(t *testing.T) {
	var targetHits atomic.Int32
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		targetHits.Add(1)
	}))
	defer target.Close()
	origin := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, target.URL+r.URL.Path, http.StatusTemporaryRedirect)
	}))
	defer origin.Close()

	storage, err := localStorage(origin.URL, "service-key")
	if err != nil {
		t.Fatalf("localStorage: %v", err)
	}
	err = storage.put(context.Background(), "kudo-images/x.jpg", "image/jpeg", []byte("x"))
	if err == nil || !strings.Contains(err.Error(), "307") {
		t.Fatalf("put through a redirect = %v, want a 307 failure", err)
	}
	if n := targetHits.Load(); n != 0 {
		t.Fatalf("redirect target called %d times; the service key left the Storage host", n)
	}
}

// The seed rewrites auth.users and business rows: it must never reach a remote host.
func TestLocalOwnerConfigRefusesNonLoopbackHosts(t *testing.T) {
	for _, raw := range []string{
		"postgres://postgres:pw@127.0.0.1:54322/postgres",
		"postgres://postgres:pw@localhost:54322/postgres",
		"postgres://postgres:pw@[::1]:54322/postgres",
	} {
		if _, err := localOwnerConfig(raw); err != nil {
			t.Errorf("localOwnerConfig(%q) = %v, want accepted", raw, err)
		}
	}
	for _, raw := range []string{
		"",
		"postgres://postgres:pw@db.example.supabase.co:5432/postgres",
		"postgres://postgres:pw@127.0.0.1:54322,db.example.com:5432/postgres",
	} {
		if _, err := localOwnerConfig(raw); err == nil {
			t.Errorf("localOwnerConfig(%q) accepted a non-local target", raw)
		}
	}
}

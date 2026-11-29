package campaign

import (
	"encoding/json"
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"
)

// str is a JSON string value as the browser sends it.
func str(s string) json.RawMessage {
	b, _ := json.Marshal(s)
	return b
}

func validRequest() Request {
	return Request{
		Name:       str("  Campaign x2 heart  "),
		StartsAt:   str("2025-12-23T10:00"),
		EndsAt:     str("2025-12-24T10:00"),
		Multiplier: json.RawMessage("3"),
	}
}

func fieldsOf(t *testing.T, err error) []FieldError {
	t.Helper()
	var invalid *ValidationError
	if !errors.As(err, &invalid) {
		t.Fatalf("err = %v, want *ValidationError", err)
	}
	return invalid.Fields
}

func TestValidRequestIsTrimmedAndReadInVietnamTime(t *testing.T) {
	got, err := validateRequest(validRequest(), true)
	if err != nil {
		t.Fatal(err)
	}
	want := Input{
		Name:       "Campaign x2 heart",
		StartsAt:   time.Date(2025, 12, 23, 3, 0, 0, 0, time.UTC),
		EndsAt:     time.Date(2025, 12, 24, 3, 0, 0, 0, time.UTC),
		Multiplier: 3,
	}
	if got != want {
		t.Fatalf("validateRequest = %+v, want %+v", got, want)
	}
}

// BR-003: an omitted multiplier means 2 on create only; on edit all four values are required.
func TestOmittedMultiplierDefaultsToTwoOnCreateOnly(t *testing.T) {
	for _, raw := range []json.RawMessage{nil, json.RawMessage("null")} {
		req := validRequest()
		req.Multiplier = raw
		got, err := validateRequest(req, true)
		if err != nil || got.Multiplier != DefaultMultiplier {
			t.Fatalf("create with multiplier %q = %+v, %v; want multiplier 2", raw, got, err)
		}
		_, err = validateRequest(req, false)
		if f := fieldsOf(t, err); !reflect.DeepEqual(f, []FieldError{{"multiplier", fieldRequired}}) {
			t.Fatalf("edit with multiplier %q: fields = %v", raw, f)
		}
	}
}

// SC-002 / BR-001..BR-003, FR-602: every refused field gets its own code; nothing else is reported.
func TestEachRuleRefusesItsOwnField(t *testing.T) {
	cases := []struct {
		name   string
		change func(*Request)
		want   FieldError
	}{
		{"missing name", func(r *Request) { r.Name = nil }, FieldError{"name", fieldRequired}},
		{"blank name", func(r *Request) { r.Name = str(" \t  ") }, FieldError{"name", fieldRequired}},
		{"101 characters", func(r *Request) { r.Name = str(strings.Repeat("ộ", 101)) }, FieldError{"name", fieldTooLong}},
		{"control character", func(r *Request) { r.Name = str("x2\x00heart") }, FieldError{"name", fieldInvalid}},
		{"null name", func(r *Request) { r.Name = json.RawMessage("null") }, FieldError{"name", fieldRequired}},
		{"name as a number", func(r *Request) { r.Name = json.RawMessage("5") }, FieldError{"name", fieldInvalid}},
		{"start as a number", func(r *Request) { r.StartsAt = json.RawMessage("123") }, FieldError{"startsAt", fieldInvalid}},
		{"end as an object", func(r *Request) { r.EndsAt = json.RawMessage(`{"at":"2025-12-24T10:00"}`) }, FieldError{"endsAt", fieldInvalid}},
		{"null end", func(r *Request) { r.EndsAt = json.RawMessage("null") }, FieldError{"endsAt", fieldRequired}},
		{"missing start", func(r *Request) { r.StartsAt = nil }, FieldError{"startsAt", fieldRequired}},
		{"empty start", func(r *Request) { r.StartsAt = str("") }, FieldError{"startsAt", fieldRequired}},
		{"malformed start", func(r *Request) { r.StartsAt = str("23/12/2025 10:00") }, FieldError{"startsAt", fieldInvalid}},
		{"malformed end", func(r *Request) { r.EndsAt = str("2025-12-24T10:00:00Z") }, FieldError{"endsAt", fieldInvalid}},
		{"missing end", func(r *Request) { r.EndsAt = nil }, FieldError{"endsAt", fieldRequired}},
		{"end equal to start", func(r *Request) { r.EndsAt = str("2025-12-23T10:00") }, FieldError{"endsAt", fieldNotAfterStart}},
		{"end before start", func(r *Request) { r.EndsAt = str("2025-12-23T09:59") }, FieldError{"endsAt", fieldNotAfterStart}},
		{"multiplier 1", func(r *Request) { r.Multiplier = json.RawMessage("1") }, FieldError{"multiplier", fieldOutOfRange}},
		{"multiplier 11", func(r *Request) { r.Multiplier = json.RawMessage("11") }, FieldError{"multiplier", fieldOutOfRange}},
		{"multiplier 2.5", func(r *Request) { r.Multiplier = json.RawMessage("2.5") }, FieldError{"multiplier", fieldInvalid}},
		{"multiplier 2.0", func(r *Request) { r.Multiplier = json.RawMessage("2.0") }, FieldError{"multiplier", fieldInvalid}},
		{"multiplier 2e0", func(r *Request) { r.Multiplier = json.RawMessage("2e0") }, FieldError{"multiplier", fieldInvalid}},
		{"multiplier as text", func(r *Request) { r.Multiplier = json.RawMessage(`"3"`) }, FieldError{"multiplier", fieldInvalid}},
		{"multiplier overflow", func(r *Request) { r.Multiplier = json.RawMessage("99999999999999999999") }, FieldError{"multiplier", fieldInvalid}},
		{"negative multiplier", func(r *Request) { r.Multiplier = json.RawMessage("-3") }, FieldError{"multiplier", fieldOutOfRange}},
	}
	for _, c := range cases {
		req := validRequest()
		c.change(&req)
		for _, creating := range []bool{true, false} {
			_, err := validateRequest(req, creating)
			if f := fieldsOf(t, err); !reflect.DeepEqual(f, []FieldError{c.want}) {
				t.Errorf("%s (create=%v): fields = %v, want [%v]", c.name, creating, f, c.want)
			}
		}
	}
}

// A name of exactly 100 code points (multi-byte included) is the longest accepted (BR-001).
func TestHundredCharacterNameIsAccepted(t *testing.T) {
	req := validRequest()
	req.Name = str(strings.Repeat("ộ", 100))
	if _, err := validateRequest(req, true); err != nil {
		t.Fatalf("100-character name refused: %v", err)
	}
}

// FR-402: several wrong fields are all reported at once, in form order.
func TestEveryWrongFieldIsReported(t *testing.T) {
	req := Request{Name: str(""), StartsAt: str("2025-12-23T10:00"), EndsAt: str("bad"), Multiplier: json.RawMessage("0")}
	want := []FieldError{{"name", fieldRequired}, {"endsAt", fieldInvalid}, {"multiplier", fieldOutOfRange}}
	_, err := validateRequest(req, true)
	if f := fieldsOf(t, err); !reflect.DeepEqual(f, want) {
		t.Fatalf("fields = %v, want %v", f, want)
	}
}

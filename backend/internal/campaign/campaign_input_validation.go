package campaign

import (
	"bytes"
	"encoding/json"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// Campaign rules (technical-spec § 4.6; the table's check constraints back them).
const (
	NameMaxChars      = 100 // BR-001, code points after trimming (char_length)
	MinMultiplier     = 2   // BR-003 (G14)
	MaxMultiplier     = 10  // BR-003 (G14)
	DefaultMultiplier = 2   // BR-003: preset on the Add form, applied when create omits it
)

// Field error codes of a 422 `validation_failed` answer (FR-402, FR-602).
const (
	fieldRequired      = "required"
	fieldInvalid       = "invalid" // malformed time, non-whole multiplier, control character in the name
	fieldTooLong       = "too_long"
	fieldNotAfterStart = "not_after_start"
	fieldOutOfRange    = "out_of_range"
)

// FieldError names one refused field.
type FieldError struct {
	Field string `json:"field"`
	Code  string `json:"code"`
}

// ValidationError lists every refused field in form order; nothing is written.
type ValidationError struct {
	Fields []FieldError
}

func (e *ValidationError) Error() string { return "campaign input is invalid" }

// Request is the POST / PATCH body: `{ name, startsAt, endsAt, multiplier }`
// with times as `YYYY-MM-DDTHH:mm` in Asia/Ho_Chi_Minh (BR-007). Every value
// is kept raw, so a wrong JSON type (a number for the name, text for the
// multiplier) is a field error like any malformed value, not a malformed body
// (FR-602, review W3). The author never comes from the body (BR-006).
type Request struct {
	Name       json.RawMessage `json:"name"`
	StartsAt   json.RawMessage `json:"startsAt"`
	EndsAt     json.RawMessage `json:"endsAt"`
	Multiplier json.RawMessage `json:"multiplier"`
}

// isAbsent is a value that was not sent or sent as null.
func isAbsent(raw json.RawMessage) bool {
	raw = bytes.TrimSpace(raw)
	return len(raw) == 0 || bytes.Equal(raw, []byte("null"))
}

// stringValue reads a JSON string; ok is false for any other JSON type.
func stringValue(raw json.RawMessage) (string, bool) {
	var s string
	if err := json.Unmarshal(raw, &s); err != nil {
		return "", false
	}
	return s, true
}

// Input is a request that passed every rule: what gets stored.
type Input struct {
	Name       string
	StartsAt   time.Time
	EndsAt     time.Time
	Multiplier int32
}

// validateRequest applies BR-001, BR-002, BR-003 and BR-007, reporting every
// refused field. Only create (A2) may omit the multiplier; edit (A3) sends all four.
func validateRequest(req Request, creating bool) (Input, error) {
	var in Input
	var fields []FieldError
	refuse := func(field, code string) { fields = append(fields, FieldError{field, code}) }

	if code := checkName(req.Name, &in.Name); code != "" {
		refuse("name", code)
	}
	startCode := checkTime(req.StartsAt, &in.StartsAt)
	if startCode != "" {
		refuse("startsAt", startCode)
	}
	endCode := checkTime(req.EndsAt, &in.EndsAt)
	if endCode == "" && startCode == "" && !in.EndsAt.After(in.StartsAt) {
		endCode = fieldNotAfterStart // BR-002: equal is refused too
	}
	if endCode != "" {
		refuse("endsAt", endCode)
	}
	if code := checkMultiplier(req.Multiplier, creating, &in.Multiplier); code != "" {
		refuse("multiplier", code)
	}
	if len(fields) > 0 {
		return Input{}, &ValidationError{Fields: fields}
	}
	return in, nil
}

// checkName is BR-001: 1..100 code points after trimming; a control character
// (NUL, newline) is refused rather than stored in a one-line name.
func checkName(raw json.RawMessage, out *string) string {
	if isAbsent(raw) {
		return fieldRequired
	}
	value, ok := stringValue(raw)
	if !ok {
		return fieldInvalid
	}
	name := strings.TrimSpace(value)
	switch {
	case name == "":
		return fieldRequired
	case strings.ContainsFunc(name, unicode.IsControl):
		return fieldInvalid
	case utf8.RuneCountInString(name) > NameMaxChars:
		return fieldTooLong
	}
	*out = name
	return ""
}

// checkTime reads one typed time (BR-007, FR-602).
func checkTime(raw json.RawMessage, out *time.Time) string {
	if isAbsent(raw) {
		return fieldRequired
	}
	value, ok := stringValue(raw)
	switch {
	case !ok:
		return fieldInvalid
	case value == "":
		return fieldRequired
	}
	t, err := ParseLocalMinute(value)
	if err != nil {
		return fieldInvalid
	}
	*out = t
	return ""
}

// checkMultiplier is BR-003: a whole JSON number from 2 to 10. A fraction,
// exponent, string or overflow is invalid; null or absent is 2 on create only.
func checkMultiplier(raw json.RawMessage, creating bool, out *int32) string {
	raw = bytes.TrimSpace(raw)
	if isAbsent(raw) {
		if !creating {
			return fieldRequired
		}
		*out = DefaultMultiplier
		return ""
	}
	n, err := strconv.ParseInt(string(raw), 10, 32)
	switch {
	case err != nil:
		return fieldInvalid
	case n < MinMultiplier || n > MaxMultiplier:
		return fieldOutOfRange
	}
	*out = int32(n)
	return ""
}

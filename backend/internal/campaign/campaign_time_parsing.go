// Package campaign serves the admin campaign settings (F012): list, add, edit
// and delete heart-boost campaigns. Every route is ADMIN class (PROFILE +
// RequireAdmin, BR-006); F008 reads the rows at heart time.
package campaign

import (
	"errors"
	"time"
	_ "time/tzdata" // the campaign zone must load even where the host has no zoneinfo
)

// Time configuration (technical-spec § 4.6, BR-007).
const (
	// ReportTimeZone is where admins type and read campaign times (D007).
	ReportTimeZone = "Asia/Ho_Chi_Minh"
	// LocalMinuteLayout is the request format of startsAt / endsAt: a wall
	// clock time to the minute, without offset (`YYYY-MM-DDTHH:mm`).
	LocalMinuteLayout = "2006-01-02T15:04"
)

var reportLocation = mustLoadLocation(ReportTimeZone)

func mustLoadLocation(name string) *time.Location {
	loc, err := time.LoadLocation(name)
	if err != nil {
		panic("campaign: load report time zone: " + err.Error())
	}
	return loc
}

// errInvalidLocalTime is a startsAt / endsAt that is not a real
// `YYYY-MM-DDTHH:mm` wall clock time.
var errInvalidLocalTime = errors.New("campaign: not a YYYY-MM-DDTHH:mm time")

// ParseLocalMinute reads a typed `YYYY-MM-DDTHH:mm` in Asia/Ho_Chi_Minh and
// returns the absolute instant it names (BR-007): "2025-12-23T10:00" is
// 2025-12-23T03:00:00Z. Only that exact zero-padded shape is read: Go's
// layout alone would also take a one-digit hour ("T9:00"), so the length is
// checked first (review W1). Seconds, offsets, other separators and
// impossible dates (30 February, 24:00) are refused, as is year 0, which
// Postgres has no name for.
func ParseLocalMinute(raw string) (time.Time, error) {
	if len(raw) != len(LocalMinuteLayout) {
		return time.Time{}, errInvalidLocalTime
	}
	t, err := time.ParseInLocation(LocalMinuteLayout, raw, reportLocation)
	if err != nil || t.Year() < 1 {
		return time.Time{}, errInvalidLocalTime
	}
	return t.UTC(), nil
}

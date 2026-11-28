package campaign

import (
	"testing"
	"time"
)

// SC-006 / BR-007: a typed wall clock time is read in Asia/Ho_Chi_Minh (UTC+7,
// no daylight saving) and stored as the absolute instant it names.
func TestParseLocalMinuteReadsVietnamTime(t *testing.T) {
	cases := map[string]time.Time{
		"2025-12-23T10:00": time.Date(2025, 12, 23, 3, 0, 0, 0, time.UTC),
		"2025-12-24T00:00": time.Date(2025, 12, 23, 17, 0, 0, 0, time.UTC), // midnight local is the previous UTC day
		"2025-12-23T23:59": time.Date(2025, 12, 23, 16, 59, 0, 0, time.UTC),
		"2005-03-01T06:59": time.Date(2005, 2, 28, 23, 59, 0, 0, time.UTC), // month boundary
	}
	for raw, want := range cases {
		got, err := ParseLocalMinute(raw)
		if err != nil {
			t.Fatalf("ParseLocalMinute(%q): %v", raw, err)
		}
		if !got.Equal(want) || got.Location() != time.UTC {
			t.Errorf("ParseLocalMinute(%q) = %s, want %s in UTC", raw, got, want)
		}
	}
}

// FR-602: anything but a real `YYYY-MM-DDTHH:mm` is refused, whatever the browser allowed.
func TestParseLocalMinuteRefusesMalformedTimes(t *testing.T) {
	for _, raw := range []string{
		"",
		"2025-12-23",
		"2025-12-23 10:00",
		"2025-12-23T10:00:00",
		"2025-12-23T10:00Z",
		"2025-12-23T10:00+07:00",
		"2025-12-23T9:00", // the hour and minute are always two digits (review W1)
		"2025-12-23T09:5",
		"2025-12-3T09:05",
		"23/12/2025 10:00",
		"2025-02-30T10:00",
		"2025-12-23T24:00",
		"2025-12-23T10:60",
		"0000-01-01T00:00",
		" 2025-12-23T10:00",
	} {
		if got, err := ParseLocalMinute(raw); err == nil {
			t.Errorf("ParseLocalMinute(%q) = %s, want an error", raw, got)
		}
	}
}

package application

import (
	"encoding/json"
	"testing"
	"time"
)

func TestDecodePreferencesReturnsVersionedDefaultsForNull(t *testing.T) {
	preferences, err := decodePreferences(nil)
	if err != nil {
		t.Fatal(err)
	}
	if preferences.Version != 1 || preferences.Revision != 0 {
		t.Fatalf("unexpected defaults: %+v", preferences)
	}
	if preferences.Appearance.ThemeMode != "system" || !preferences.Appearance.MagneticCursorEnabled {
		t.Fatalf("unexpected default appearance: %+v", preferences.Appearance)
	}
}

func TestDecodePreferencesAcceptsStrictAppearanceDocument(t *testing.T) {
	want := UserPreferences{
		Version:  1,
		Revision: 4,
		Appearance: AppearancePreferences{
			ThemeMode:             "dark",
			MagneticCursorEnabled: false,
		},
		UpdatedAt: time.Date(2026, time.August, 1, 2, 3, 4, 0, time.UTC),
	}
	value, err := json.Marshal(want)
	if err != nil {
		t.Fatal(err)
	}
	got, err := decodePreferences(value)
	if err != nil {
		t.Fatal(err)
	}
	if got.Revision != want.Revision || got.Appearance != want.Appearance || !got.UpdatedAt.Equal(want.UpdatedAt) {
		t.Fatalf("decodePreferences() = %+v, want %+v", got, want)
	}
}

func TestDecodePreferencesRejectsUnknownThemeMode(t *testing.T) {
	value := json.RawMessage(`{"version":1,"revision":1,"appearance":{"themeMode":"sepia","magneticCursorEnabled":true},"updatedAt":"2026-08-01T00:00:00Z"}`)
	if _, err := decodePreferences(value); err == nil {
		t.Fatal("decodePreferences() accepted an unsupported theme mode")
	}
}

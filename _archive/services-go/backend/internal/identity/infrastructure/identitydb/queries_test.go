package identitydb

import (
	"context"
	"regexp"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
)

func TestPreferenceQueriesScanNormalizedDatabaseNull(t *testing.T) {
	database, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = database.Close() })

	queries := New(database)
	tests := []struct {
		name  string
		query string
		read  func() ([]byte, error)
	}{
		{
			name:  "read",
			query: getUserPreferences,
			read: func() ([]byte, error) {
				return queries.GetUserPreferences(context.Background(), 7)
			},
		},
		{
			name:  "read for update",
			query: getUserPreferencesForUpdate,
			read: func() ([]byte, error) {
				return queries.GetUserPreferencesForUpdate(context.Background(), 7)
			},
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if !strings.Contains(test.query, "COALESCE(preferences_json, CAST('null' AS JSON))") {
				t.Fatal("generated preference query no longer normalizes SQL NULL")
			}
			mock.ExpectQuery(regexp.QuoteMeta(test.query)).
				WithArgs(uint64(7)).
				WillReturnRows(sqlmock.NewRows([]string{"preferences_json"}).AddRow([]byte("null")))

			value, err := test.read()
			if err != nil {
				t.Fatal(err)
			}
			if string(value) != "null" {
				t.Fatalf("preferences = %q, want JSON null", value)
			}
		})
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestDeleteOwnedInactiveSessionRequiresRevocationOrExpiry(t *testing.T) {
	database, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = database.Close() })

	if !strings.Contains(deleteOwnedInactiveSession, "revoked_at IS NOT NULL OR expires_at <= CURRENT_TIMESTAMP") {
		t.Fatal("session record deletion no longer requires revocation or expiry")
	}

	publicID := []byte("0123456789abcdef")
	mock.ExpectExec(regexp.QuoteMeta(deleteOwnedInactiveSession)).
		WithArgs(publicID, uint64(7)).
		WillReturnResult(sqlmock.NewResult(0, 1))

	result, err := New(database).DeleteOwnedInactiveSession(context.Background(), DeleteOwnedInactiveSessionParams{
		PublicID: publicID,
		UserID:   7,
	})
	if err != nil {
		t.Fatal(err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		t.Fatal(err)
	}
	if affected != 1 {
		t.Fatalf("affected rows = %d, want 1", affected)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

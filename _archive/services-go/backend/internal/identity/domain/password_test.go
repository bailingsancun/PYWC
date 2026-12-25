package domain

import "testing"

func TestPasswordRoundTrip(t *testing.T) {
	hash, err := HashPassword("a-valid-password")
	if err != nil {
		t.Fatal(err)
	}
	if !VerifyPassword("a-valid-password", hash) {
		t.Fatal("expected password to verify")
	}
	if VerifyPassword("another-password", hash) {
		t.Fatal("unexpected password verification")
	}
}

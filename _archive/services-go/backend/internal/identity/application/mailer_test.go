package application

import (
	"context"
	"encoding/json"
	"net/url"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
)

func TestLocalMailerWritesHTTPSVerificationURL(t *testing.T) {
	directory := t.TempDir()
	challengeID := uuid.MustParse("019fb000-0000-7000-8000-000000000001")
	token := "abcdefghijklmnopqrstuvwxyz1234567890ABCDEFG"
	mailer := NewMailer(config.Config{Environment: "local", MailboxDirectory: directory, WebBaseURL: "https://cloud-shadow.test"})

	messageID, err := mailer.SendVerification(context.Background(), "member@example.test", challengeID, token, time.Now().Add(30*time.Minute))
	if err != nil {
		t.Fatalf("SendVerification() error = %v", err)
	}
	content, err := os.ReadFile(filepath.Join(directory, messageID+".json"))
	if err != nil {
		t.Fatalf("read local message: %v", err)
	}
	var message VerificationMessage
	if err := json.Unmarshal(content, &message); err != nil {
		t.Fatalf("decode local message: %v", err)
	}
	verificationURL, err := url.Parse(message.VerificationURL)
	if err != nil {
		t.Fatalf("parse verification URL: %v", err)
	}
	if verificationURL.Scheme != "https" || verificationURL.Host != "cloud-shadow.test" || verificationURL.Path != "/verify-email" {
		t.Fatalf("verification URL = %q", message.VerificationURL)
	}
	fragment, err := url.ParseQuery(verificationURL.Fragment)
	if err != nil {
		t.Fatalf("parse verification URL fragment: %v", err)
	}
	if fragment.Get("challenge") != challengeID.String() || fragment.Get("token") != token {
		t.Fatalf("verification URL fragment = %q", verificationURL.Fragment)
	}
}

func TestNewMailerUsesSMTPWhenConfiguredInLocalEnvironment(t *testing.T) {
	mailer := NewMailer(config.Config{
		Environment:  "local",
		SMTPAddress:  "smtp.163.com:465",
		SMTPUsername: "member@163.com",
		SMTPPassword: "client-authorization-code",
		SMTPFrom:     "member@163.com",
		SMTPTLSMode:  "implicit",
		WebBaseURL:   "https://cloud-shadow.test",
	})

	if _, ok := mailer.(*SMTPMailer); !ok {
		t.Fatalf("NewMailer() returned %T, want *SMTPMailer", mailer)
	}
}

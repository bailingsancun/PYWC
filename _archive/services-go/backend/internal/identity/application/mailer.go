package application

import (
	"context"
	"crypto/rand"
	"crypto/tls"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"mime"
	"net"
	"net/smtp"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
)

type VerificationMessage struct {
	MessageID       string    `json:"messageId"`
	To              string    `json:"to"`
	ChallengeID     string    `json:"challengeId"`
	Token           string    `json:"token"`
	ExpiresAt       time.Time `json:"expiresAt"`
	VerificationURL string    `json:"verificationUrl"`
}

type Mailer interface {
	SendVerification(context.Context, string, uuid.UUID, string, time.Time) (string, error)
}

type LocalMailer struct {
	directory  string
	webBaseURL string
}

func NewMailer(cfg config.Config) Mailer {
	if cfg.SMTPAddress == "" {
		return &LocalMailer{directory: cfg.MailboxDirectory, webBaseURL: cfg.WebBaseURL}
	}
	return &SMTPMailer{address: cfg.SMTPAddress, username: cfg.SMTPUsername, password: cfg.SMTPPassword, from: cfg.SMTPFrom, tlsMode: cfg.SMTPTLSMode, webBaseURL: cfg.WebBaseURL}
}

func (m *LocalMailer) SendVerification(_ context.Context, to string, challengeID uuid.UUID, token string, expiresAt time.Time) (string, error) {
	if err := os.MkdirAll(m.directory, 0o700); err != nil {
		return "", fmt.Errorf("create local mailbox: %w", err)
	}
	messageID, err := randomMessageID()
	if err != nil {
		return "", err
	}
	verificationURL, err := buildVerificationURL(m.webBaseURL, challengeID, token)
	if err != nil {
		return "", err
	}
	message := VerificationMessage{MessageID: messageID, To: to, ChallengeID: challengeID.String(), Token: token, ExpiresAt: expiresAt, VerificationURL: verificationURL}
	content, err := json.MarshalIndent(message, "", "  ")
	if err != nil {
		return "", err
	}
	path := filepath.Join(m.directory, messageID+".json")
	if err := os.WriteFile(path, content, 0o600); err != nil {
		return "", fmt.Errorf("write local verification message: %w", err)
	}
	return messageID, nil
}

type SMTPMailer struct {
	address    string
	username   string
	password   string
	from       string
	tlsMode    string
	webBaseURL string
}

func (m *SMTPMailer) SendVerification(ctx context.Context, to string, challengeID uuid.UUID, token string, expiresAt time.Time) (string, error) {
	messageID, err := randomMessageID()
	if err != nil {
		return "", err
	}
	verificationURL, err := buildVerificationURL(m.webBaseURL, challengeID, token)
	if err != nil {
		return "", err
	}
	host, _, err := net.SplitHostPort(m.address)
	if err != nil {
		return "", fmt.Errorf("parse SMTP address: %w", err)
	}
	client, err := openSMTPClient(ctx, m.address, host, m.tlsMode)
	if err != nil {
		return "", err
	}
	defer client.Close()

	auth := smtp.PlainAuth("", m.username, m.password, host)
	if err := client.Auth(auth); err != nil {
		return "", fmt.Errorf("authenticate SMTP client: %w", err)
	}
	if err := client.Mail(m.from); err != nil {
		return "", fmt.Errorf("set SMTP sender: %w", err)
	}
	if err := client.Rcpt(to); err != nil {
		return "", fmt.Errorf("set SMTP recipient: %w", err)
	}
	writer, err := client.Data()
	if err != nil {
		return "", fmt.Errorf("start SMTP message: %w", err)
	}
	body := fmt.Sprintf("From: %s <%s>\r\nTo: %s\r\nSubject: %s\r\nMessage-ID: <%s@cloud-shadow>\r\nDate: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n请打开以下链接验证你的云上皮影账号：\r\n%s\r\n\r\n链接将在 %s 失效。\r\n如果这不是你的操作，请忽略本邮件。\r\n", mime.QEncoding.Encode("UTF-8", "云上皮影"), m.from, to, mime.QEncoding.Encode("UTF-8", "验证你的云上皮影账号"), messageID, time.Now().Format(time.RFC1123Z), verificationURL, expiresAt.Format(time.RFC3339))
	if _, err := writer.Write([]byte(body)); err != nil {
		_ = writer.Close()
		return "", fmt.Errorf("write SMTP message: %w", err)
	}
	if err := writer.Close(); err != nil {
		return "", fmt.Errorf("finish SMTP message: %w", err)
	}
	if err := client.Quit(); err != nil {
		return "", fmt.Errorf("close SMTP session: %w", err)
	}
	return messageID, nil
}

func openSMTPClient(ctx context.Context, address, host, tlsMode string) (*smtp.Client, error) {
	dialer := &net.Dialer{Timeout: 15 * time.Second}
	connection, err := dialer.DialContext(ctx, "tcp", address)
	if err != nil {
		return nil, fmt.Errorf("connect to SMTP server: %w", err)
	}
	deadline := time.Now().Add(30 * time.Second)
	if contextDeadline, ok := ctx.Deadline(); ok && contextDeadline.Before(deadline) {
		deadline = contextDeadline
	}
	if err := connection.SetDeadline(deadline); err != nil {
		_ = connection.Close()
		return nil, fmt.Errorf("set SMTP deadline: %w", err)
	}

	tlsConfig := &tls.Config{ServerName: host, MinVersion: tls.VersionTLS12}
	if tlsMode == "implicit" {
		tlsConnection := tls.Client(connection, tlsConfig)
		if err := tlsConnection.HandshakeContext(ctx); err != nil {
			_ = connection.Close()
			return nil, fmt.Errorf("negotiate implicit SMTP TLS: %w", err)
		}
		client, err := smtp.NewClient(tlsConnection, host)
		if err != nil {
			_ = tlsConnection.Close()
			return nil, fmt.Errorf("create SMTP client: %w", err)
		}
		return client, nil
	}

	client, err := smtp.NewClient(connection, host)
	if err != nil {
		_ = connection.Close()
		return nil, fmt.Errorf("create SMTP client: %w", err)
	}
	if supported, _ := client.Extension("STARTTLS"); !supported {
		_ = client.Close()
		return nil, fmt.Errorf("SMTP server does not support STARTTLS")
	}
	if err := client.StartTLS(tlsConfig); err != nil {
		_ = client.Close()
		return nil, fmt.Errorf("negotiate SMTP STARTTLS: %w", err)
	}
	return client, nil
}

func buildVerificationURL(webBaseURL string, challengeID uuid.UUID, token string) (string, error) {
	value, err := url.Parse(webBaseURL)
	if err != nil {
		return "", fmt.Errorf("parse web base URL: %w", err)
	}
	value.Path = strings.TrimRight(value.Path, "/") + "/verify-email"
	fragment := url.Values{}
	fragment.Set("challenge", challengeID.String())
	fragment.Set("token", token)
	value.Fragment = fragment.Encode()
	return value.String(), nil
}

func randomMessageID() (string, error) {
	value := make([]byte, 16)
	if _, err := rand.Read(value); err != nil {
		return "", err
	}
	return hex.EncodeToString(value), nil
}

package main

import (
	"context"
	"database/sql"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"

	_ "github.com/go-sql-driver/mysql"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
	"github.com/cloud-shadow/platform/services/backend/internal/identity/application"
	"github.com/cloud-shadow/platform/services/backend/internal/identity/domain"
)

func main() {
	if len(os.Args) < 3 || os.Args[1] != "users" || os.Args[2] != "bootstrap" {
		fmt.Fprintln(os.Stderr, "usage: cloudshadowctl users bootstrap --email EMAIL --display-name NAME --roles editor,reviewer --password-stdin")
		os.Exit(2)
	}
	flags := flag.NewFlagSet("users bootstrap", flag.ExitOnError)
	email := flags.String("email", "", "email address")
	displayName := flags.String("display-name", "", "display name")
	rolesValue := flags.String("roles", "editor", "comma-separated editor/reviewer roles")
	passwordStdin := flags.Bool("password-stdin", false, "read password from stdin")
	_ = flags.Parse(os.Args[3:])
	if *email == "" || *displayName == "" || !*passwordStdin {
		flags.Usage()
		os.Exit(2)
	}
	passwordBytes, err := io.ReadAll(io.LimitReader(os.Stdin, 1024))
	if err != nil {
		fatal(err)
	}
	password := strings.TrimSpace(string(passwordBytes))
	if password == "" {
		fatal(fmt.Errorf("password stdin was empty"))
	}
	cfg, err := config.Load()
	if err != nil {
		fatal(err)
	}
	database, err := sql.Open("mysql", cfg.DatabaseDSN)
	if err != nil {
		fatal(err)
	}
	defer database.Close()
	service, err := application.NewService(database, domain.NewTokenManager(cfg), application.NewMailer(cfg))
	if err != nil {
		fatal(err)
	}
	roles := []string{}
	for _, role := range strings.Split(*rolesValue, ",") {
		if role = strings.TrimSpace(role); role != "" {
			roles = append(roles, role)
		}
	}
	user, err := service.Bootstrap(context.Background(), *email, password, *displayName, roles)
	if err != nil {
		fatal(err)
	}
	fmt.Printf("created user %s with roles %s\n", user.PublicID, strings.Join(user.Roles, ","))
}

func fatal(err error) {
	fmt.Fprintln(os.Stderr, "error:", err)
	os.Exit(1)
}

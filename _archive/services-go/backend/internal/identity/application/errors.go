package application

import "errors"

var (
	ErrInvalidInput       = errors.New("invalid input")
	ErrEmailAlreadyUsed   = errors.New("email already used")
	ErrInvalidCredentials = errors.New("invalid credentials")
	ErrUnauthenticated    = errors.New("unauthenticated")
	ErrNotFound           = errors.New("not found")
	ErrRateLimited        = errors.New("rate limited")
	ErrInvalidChallenge   = errors.New("invalid verification challenge")
	ErrPreferenceConflict = errors.New("preference revision conflict")
)

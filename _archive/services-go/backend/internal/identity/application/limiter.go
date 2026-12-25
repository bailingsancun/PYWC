package application

import (
	"sync"
	"time"
)

type limitRecord struct {
	count int
	start time.Time
}

type RateLimiter struct {
	mu      sync.Mutex
	window  time.Duration
	maximum int
	records map[string]limitRecord
}

func NewRateLimiter(window time.Duration, maximum int) *RateLimiter {
	return &RateLimiter{window: window, maximum: maximum, records: make(map[string]limitRecord)}
}

func (l *RateLimiter) Allow(key string, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	record := l.records[key]
	if now.Sub(record.start) >= l.window || record.start.IsZero() {
		l.records[key] = limitRecord{count: 1, start: now}
		return true
	}
	if record.count >= l.maximum {
		return false
	}
	record.count++
	l.records[key] = record
	return true
}

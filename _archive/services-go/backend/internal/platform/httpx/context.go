package httpx

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
)

type requestContextKey struct{}
type traceContextKey struct{}

const (
	TraceKey   = "cloud-shadow.trace-id"
	RequestKey = "cloud-shadow.request"
)

func WithRequest(ctx context.Context, request *http.Request, traceID string) context.Context {
	ctx = context.WithValue(ctx, requestContextKey{}, request)
	return context.WithValue(ctx, traceContextKey{}, traceID)
}

func Request(ctx context.Context) *http.Request {
	if ginContext, ok := ctx.(*gin.Context); ok && ginContext.Request != nil {
		return ginContext.Request
	}
	if getter, ok := ctx.(interface{ Get(string) (any, bool) }); ok {
		if request, exists := getter.Get(RequestKey); exists {
			if value, valid := request.(*http.Request); valid {
				return value
			}
		}
	}
	request, _ := ctx.Value(requestContextKey{}).(*http.Request)
	return request
}

func TraceID(ctx context.Context) string {
	ctx = StandardContext(ctx)
	if getter, ok := ctx.(interface{ Get(string) (any, bool) }); ok {
		if traceID, exists := getter.Get(TraceKey); exists {
			if value, valid := traceID.(string); valid {
				return value
			}
		}
	}
	traceID, _ := ctx.Value(traceContextKey{}).(string)
	return traceID
}

func StandardContext(ctx context.Context) context.Context {
	if ginContext, ok := ctx.(*gin.Context); ok && ginContext.Request != nil {
		return ginContext.Request.Context()
	}
	return ctx
}

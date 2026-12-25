package httpx

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
)

type Problem struct {
	Type    string `json:"type"`
	Title   string `json:"title"`
	Status  int    `json:"status"`
	Detail  string `json:"detail,omitempty"`
	Code    string `json:"code"`
	TraceID string `json:"traceId"`
}

func NewProblem(ctx context.Context, status int, code, title, detail string) Problem {
	traceID := TraceID(ctx)
	return Problem{Type: "https://cloud-shadow.local/problems/" + code, Title: title, Status: status, Detail: detail, Code: code, TraceID: traceID}
}

func WriteProblem(c *gin.Context, status int, code, title, detail string) {
	problem := NewProblem(c.Request.Context(), status, code, title, detail)
	c.Header("Content-Type", "application/problem+json")
	c.JSON(status, problem)
}

func WriteInternalError(c *gin.Context, _ error) {
	WriteProblem(c, http.StatusInternalServerError, "internal.error", "服务暂时不可用", "请求未能完成，请稍后重试")
}

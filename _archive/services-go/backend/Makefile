.PHONY: generate test verify verify-generated

generate:
	go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.8.0 --config oapi-codegen.identity.yaml openapi/v2.yaml
	go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.8.0 --config oapi-codegen.knowledge.yaml openapi/v2.yaml
	go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.8.0 --config oapi-codegen.assets.yaml openapi/v2.yaml
	go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.29.0 generate

test:
	go test ./...

verify:
	go test ./...
	go vet ./...

verify-generated:
	pwsh -NoProfile -File scripts/verify-generated.ps1

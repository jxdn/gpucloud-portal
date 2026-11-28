// Package gen pins the Go tools and modules that `make gen` uses to generate
// src/api/types.ts. It is not built into the portal.
package gen

// The blank import keeps gpucloud-api in go.mod, so `go mod tidy` does not drop it.
import _ "github.com/jxdn/gpucloud-api/api"

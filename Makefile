.PHONY: install lint test build gen gen-check image

API_VERSION := $(shell cat GPUCLOUD_API_VERSION)
IMAGE ?= gpucloud-portal:dev

# The gen module must use the published gpucloud-api tag, not the local
# ~/gpucloud/go.work checkout, so the workspace is switched off.
GO_GEN := cd gen && GOWORK=off GOFLAGS=-mod=mod

install:
	npm ci

lint:
	npm run lint

test:
	npm run typecheck
	npm test

build:
	npm run build

# Generate src/api/types.ts from github.com/jxdn/gpucloud-api/api at the
# version in GPUCLOUD_API_VERSION (doc 11 §2.3). tygo is pinned in gen/go.mod.
gen:
	$(GO_GEN) go get github.com/jxdn/gpucloud-api@$(API_VERSION)
	$(GO_GEN) go mod tidy
	$(GO_GEN) go tool tygo generate --config tygo.yaml

# CI: fail if the generated types (or gen/go.mod) are stale.
gen-check: gen
	git diff --exit-code -- src/api/types.ts gen/go.mod gen/go.sum

image:
	docker build -t $(IMAGE) .

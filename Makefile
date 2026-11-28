.PHONY: install lint test build gen gen-check

API_VERSION := $(shell cat GPUCLOUD_API_VERSION)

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

# Images (T24), like gpucloud-hub and gpucloud-agent. `make images` builds for
# linux/amd64 and linux/arm64 with docker buildx on a docker-container builder
# (BUILDER, created on first use with the pinned BUILDKIT_IMAGE). The result
# stays in the builder's cache unless IMAGE_OUTPUT says otherwise (pushing is a
# release step, not done here). `make image-load` builds for this machine's
# architecture only and loads the image into the local Docker daemon, where
# gpucloud-platform's dev-up.sh runs it behind the gateway.
IMAGE_TAG      ?= dev
PLATFORMS      ?= linux/amd64,linux/arm64
IMAGE_OUTPUT   ?= type=cacheonly
BUILDER        ?= gpucloud-multiarch
BUILDKIT_IMAGE ?= moby/buildkit:v0.35.0@sha256:aa632b921ef07411d2cb77292cd34213d4f7b384001d6fceef1e1f25bf9752bb
PORTAL_IMAGE   ?= gpucloud-portal:$(IMAGE_TAG)

.PHONY: images image image-load buildx-builder

images: image

image: buildx-builder
	docker buildx build --builder $(BUILDER) --platform $(PLATFORMS) --output $(IMAGE_OUTPUT) \
		-t $(PORTAL_IMAGE) -f Dockerfile .

image-load:
	docker buildx build --load -t $(PORTAL_IMAGE) -f Dockerfile .

buildx-builder:
	@docker buildx inspect $(BUILDER) >/dev/null 2>&1 || \
		docker buildx create --name $(BUILDER) --driver docker-container \
			--driver-opt image=$(BUILDKIT_IMAGE) --bootstrap

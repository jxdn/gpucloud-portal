.PHONY: install lint test build

install:
	npm ci

lint:
	npm run lint

test:
	npm run typecheck

build:
	npm run build

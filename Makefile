.PHONY: check
check:
	npm run lint
	npm run typecheck
	npm test

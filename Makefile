# Tests and releases the kit (docs/features.md). The kit checks its own records with its own source.
.PHONY: test check check-range release install-hooks

# Each test reports its result and its elapsed time, and each test has a limit of 60 seconds.
test:
	pnpm test

check:
	node check.js docs
	node check.js commands
	node check.js events --config event-sources.json
	node check.js shipped-imports

# The commit messages and the checklist history of RANGE, because a published commit is kept. CI runs it on the commits since the
# previous release tag (core docs/spec/installation.md#release-checks). Example: make check-range RANGE=origin/main..HEAD
check-range:
	@test -n "$(RANGE)" || { echo "make check-range RANGE=<revision range>" >&2; exit 2; }
	node check.js commits "$(RANGE)"
	node check.js docs --range "$(RANGE)"

# The release of the kit: the npm pack file of this repository, which the other repositories pin by its release URL.
release:
	@test -n "$(OUT)" || { echo "make release OUT=<folder>" >&2; exit 2; }
	@mkdir -p $(OUT)
	npm pack --silent --pack-destination $(OUT)

# Sets this repository to use .githooks, which checks commit messages and records at commit time.
install-hooks:
	@git config core.hooksPath .githooks

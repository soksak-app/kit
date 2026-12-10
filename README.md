# Kit

The checks that every soksak repository runs through one executable, `sok-check`: `commits` (the commit message check; a range passes over each published commit that `kept-commits.txt` at the root of the repository names as `<full commit id> <reason>`, because a published commit is kept), `docs` (the check of documents, comments and terms; its `--range` passes over the same published commits of `kept-commits.txt`), `event source check` (the event source check of the sources and the event catalog, the event-sources heading of the core logging specification) `release` (the release gate), `move-ended-items` (which moves the ended trees of the checklist to the checklist of a release, `docs/features/<release>/features.md`), `find-checklist-item` (which prints the file and line of an item) `shipped-imports` (the check that each relative import of a shipped module names a file of the release) and `setup` (which prepares a checkout for its hooks, below). The kit also holds the checklist reader, the term list `terms.json`, and the module `github-stub.js`, whose `startGithubStub(folder)` starts the local GitHub releases API that a registry build in a test reads through `SOK_GITHUB_API`. A repository pins the release file of this kit in its `devDependencies` and runs these checks in its hooks, checks and release workflow.

`sok-check docs` refuses a closed checklist item that leaves its checklist or changes state unless the commit retires it in the changelog pair. It compares the working tree with `HEAD`; `sok-check docs --range <revision range>` compares each commit of a range with its first parent, for a push and for CI. A new checklist line takes no retired identifier, and a renumbering retires the old identifier of an open item as it does for a closed item. A commit may rename an identifier that only its branch carries, when its body names both identifiers and its changelog names the old one, and a closed item may become held when its body states its Cause. It also refuses each line of a tracked text file that a merge left as a conflict marker, as `file:line: conflict marker`.

- [Checklist](docs/features.md)
- [Changelog](CHANGELOG.md)

```sh
make install-hooks
make test
make check
```

## Setup of a checkout

`sok-check setup [repository]` prepares a clone or a new git worktree for its git hooks, the same in core, kit, registry and the clubhouse plugin. It refuses each `node_modules` of the root and of each workspace package of `pnpm-workspace.yaml` that is a symbolic link, with its path and target and exit 1, and changes neither the link nor its target, as the hooks of core refuse it (core F918). It runs `pnpm install --frozen-lockfile --prefer-offline --ignore-scripts`, which installs exactly `pnpm-lock.yaml`, and exits 1 with a message when pnpm is missing, the lockfile is missing or it does not match the manifests. It sets `core.hooksPath` to `.githooks` when the repository has that folder. A second run changes no tracked file, no lockfile and no install, and exits 0. It needs only Node and pnpm, so a repository that pins the kit runs it from the release file that its `package.json` pins, before anything is installed:

```sh
npx --yes --package "$(node -p 'require("./package.json").devDependencies["@soksak/kit"]')" sok-check setup
```

The kit itself runs `node check.js setup`.

## Release

A push to `main` and a pull request run the checks of `.github/workflows/ci.yml`, and a push releases nothing. A person starts a release after verifying it locally with `gh workflow run release.yml -R soksak-app/kit --ref main`; the run runs the same checks, and the release gate releases the version that `package.json` declares only when the remote has no tag of it.

# Kit

The checks that every soksak repository runs through one executable, `sok-check`: `commits` (the commit message check, whose subject line `type(scope): Subject (#ID)` holds at most 60 characters as a whole; a range passes over each published commit that `kept-commits.txt` at the root of the repository names as `<full commit id> <reason>`, because a published commit is kept), `docs` (the check of documents, comments and terms; its `--range` passes over the same published commits of `kept-commits.txt`), `event source check` (the event source check of the sources and the event catalog, the event-sources heading of the core logging specification) `release` (the release gate), `move-ended-items` (which moves the ended trees of the checklist to the checklist of a release, `docs/features/<release>/features.md`), `find-checklist-item` (which prints the file and line of an item) and `shipped-imports` (the check that each relative import of a shipped module names a file of the release). The kit also holds the checklist reader, the term list `terms.json`, and the module `github-stub.js`, whose `startGithubStub(folder)` starts the local GitHub releases API that a registry build in a test reads through `SOK_GITHUB_API`. A repository pins the release file of this kit in its `devDependencies` and runs these checks in its hooks, checks and release workflow.

`sok-check docs` refuses a closed checklist item that leaves its checklist or changes state unless the commit retires it in the changelog pair. It compares the working tree with `HEAD`; `sok-check docs --range <revision range>` compares each commit of a range with its first parent, for a push and for CI. A new checklist line takes no retired identifier, and a renumbering retires the old identifier of an open item as it does for a closed item. A commit may rename an identifier that only its branch carries, when its body names both identifiers and its changelog names the old one, and a closed item may become held when its body states its Cause. It also refuses each line of a tracked text file that a merge left as a conflict marker, as `file:line: conflict marker`.

- [Checklist](docs/features.md)
- [Changelog](CHANGELOG.md)

```sh
make install-hooks
make test
make check
```

## Release

A push to `main` and a pull request run the checks of `.github/workflows/ci.yml`, and a push releases nothing. A person starts a release after verifying it locally with `gh workflow run release.yml -R soksak-app/kit --ref main`; the run runs the same checks, and the release gate releases the version that `package.json` declares only when the remote has no tag of it.

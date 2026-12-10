# Changelog

[한국어](CHANGELOG.ko.md)

## Unreleased
- KR82: `sok-check setup [repository]` keeps an install, also a linked one, installs exactly pnpm-lock.yaml only without an install, and sets core.hooksPath to .githooks.
- KR80: Release 0.0.25.
- KR79: The term `release` allows the name `zip::ZipArchive`, the reader type of the Rust zip crate.
- KR78: The commit message check refuses the type `build` and subjects above 50 characters again.
- KR77: Release 0.0.24.
- KR76: The commit message check accepts the type `build` and subjects of up to 60 characters.
- KR75: Release 0.0.23.
- KR74: The term `owner` allows the name `session-owner`, the record type of a Claude Code transcript.
- KR73: The checklist history of `docs --range` passes over the commits that `kept-commits.txt` names, with the same reader as the commit message check.
- KR72: `kept-commits.txt` names each published commit whose message is kept, and the range check of `sok-check commits` passes over it.
- KR71: CI runs only at a release or by hand, and no git hook runs at a push; a run checks the commits since the previous release tag.
- KR70: A push to main runs only the checks; a person starts a release with `gh workflow run release.yml -R soksak-app/kit --ref main`.
- KR69: Release 0.0.22.
- KR68: `sok-check events` reads `.c` and `.h` files as sources of the language `c`, whose entrances are those of the native library, so an event that a C source emits counts as emitted. Red: the C source test of `test/events.test.mjs` failed, since `trackedSources` returned no file. Green: `node --test test/events.test.mjs` passes 40 of 40 tests.
- KR67: Release 0.0.21.
- KR66: `sok-check docs` refuses an active checklist item that states no `Remains:` (`남은 것:`), and an active parent without an active item below it.
- KR62: `sok-check docs` refuses a `package.json`, `Cargo.toml` or `go.mod` dependency that names a commit, so a relation between repositories is a release tag name.
- KR65: `sok-check move-ended-items` names each relative link target of a moved item from the folder of the release checklist.
- KR64: `sok-check docs` reports every error of the checklist grammar of a features file, including a closed item that holds an open item below it.
- KR63: `sok-check move-ended-items <release>` moves each ended tree of the checklist to the checklist of its release, `sok-check find-checklist-item` prints where an item is, `sok-check docs` judges the open and release checklists of a language as one checklist, and a closed item that holds an open item below it is refused.
- KR60: Release 0.0.20.
- KR61: It ships in 0.0.20 with KR60. The module `github-stub.js` exports `startGithubStub`, the local GitHub releases API that a registry build in a test reads through `SOK_GITHUB_API`. Core and the plugin fixtures import it instead of keeping copies. Its test `github-stub.test.mjs` checks the assets of page 1, the empty later pages, the 404 of another path and the 500 of a folder without releases.
- KR59: `terms.json` defines `folder grant`, the plugin.json declaration that lets a sidecar read a folder named by a global folder setting, and rejects `folder permission` and `folder access`.
- KR58: Release 0.0.19.
- KR57: The comment of the section reference rule states that a Korean particle after an anchor in plain text is part of the anchor and needs a code span. Red: the particle test passed on the unchanged code, since only the comment was wrong.
- KR56: `sok-check docs` tests each line only against the rejected synonyms whose first word the line holds, and compiles each allowed name once. The check of a core worktree takes 4.1 s instead of 51.6 to 54.7 s on the same worktree, with byte-identical output. Red: the pinned corpus test passes before and after, since no finding changes.
- KR55: The kit tests of checks, docs, checklist history, hooks, commands and shipped imports remove the temporary folders that they create, through the helper `test/temporary-folder.mjs`, so a run leaves no `records-*`, `kit-*` or `kit-records-*` folder. Red: `temp-folders.test.mjs` listed the folders left by the run.
- KR54: The docs and events tests remove each repository folder they create in the temporary directory, so no `event-sources-` or `invalid-event-sources-` folder remains. Red: `temp-folders.test.mjs` found the folders left by the run.
- KR53: The term list defines `global` for the scope of a setting or a page that belongs to the computer, and rejects `common only` and `common-only`. Red: the terms test found no `global` entry. Green: the terms test passes.
- KR52: A section reference `docs/<path>.md#<anchor>` in plain text or a code span names a missing heading or document as a violation, and an explicit anchor `<a id>` of its target is a valid anchor. Red: the new document test passed with no violation reported and failed on `actual: []`. Green: the document test file passes.
- KR50: Release 0.0.18.
- KR49: The summary of `sok-check docs` names the path and line of each record finding, and a test holds that. Red: not observed; the test passed on HEAD, so no production code changed. Green: the docs test file passes 34 of 34.
- KR48: The term list rejects `plugin capability` for `plugin category` and no longer rejects the bare word `capability`, which names MCP capabilities, the Tauri capabilities folder and other senses that have no plugin category. Red: the document test failed, reporting `capabilities` on the MCP line. Green: the test passes, and `node --test test/` passes 151 of 151 tests.
- KR47: The summary of `sok-check docs` counts untracked files and record lines under their own labels. Red: the summary test failed with no untracked summary line. Green: the test passes.
- KR46: The term list defines the notification terms notice, notice center, toast and system notification.
- KR45: The term list defines `settings tab` and `project home`.
- KR44: The term list defines `plugin category`.
- KR43: The term list defines `account` and `account home`.
- KR42: The version is 0.0.17, so the release run publishes KR39, KR40 and KR41.
- KR41: The record pattern of an account of who found or requested accepts a passive sentence whose agent is a program part and refuses the verb and `by` at the start of a clause or with a person as the agent.
- KR40: The term list defines `owned session` and `owner` for the owned session specification of core, and rejects `owned terminal` and `session owner`. Red: the owned session term test failed. Green: `test/terms.test.mjs` passes 14 of 14 tests; the full `pnpm test` needs installed dependencies and was not run.
- KR39: `sok-check shipped-imports` checks that each relative static import, re-export and string-literal dynamic import of a shipped .js or .mjs module names a file of the `pnpm pack --dry-run --json` list, and `make check` runs it; acorn 8.19.0 and acorn-walk 8.3.5 are exact dependencies. Red: `test/shipped-imports.test.mjs` failed with `ERR_MODULE_NOT_FOUND` for `shipped-imports.js`. Green: `pnpm test` reports 147 of 147 tests passing.
- KR38: The version is 0.0.16, so the release run publishes the commits after the tag v0.0.15 as v0.0.16, where the tag v0.0.15 held the release gate.
- KR37: The term list defines `fingerprint`, `generation`, `reread request`, `confirmation`, `role message`, `delivery record` and `error display` for the agent role specification of core. `make check` passes.
- KR36: The term list defines `agent role`, `role file`, `change message`, `stable identity` and `identity file`, and rejects `launch identity` for `stable identity`. `make check` passes.
- KR35: The version is 0.0.15, so the release run publishes the commits after the tag v0.0.14 as v0.0.15, where the tag v0.0.14 held the release gate.

- KR33: The term list defines `party`, a set of two or more touching content cards of one space drawn with one outer outline, with an optional leader card, and `leader`, the one card of a party that carries the leader mark and the leader color, or none. Red: the party and leader term test failed. Green: it passes.


- KR34: The kit tests remove the git variables of a hook, `GIT_DIR`, `GIT_INDEX_FILE`, `GIT_WORK_TREE`, `GIT_OBJECT_DIRECTORY`, `GIT_COMMON_DIR` and `GIT_PREFIX`, before they run git, so each test repository is its own. Red: the foreign repository test failed. Green: `pnpm test` passes 140 of 140 tests with the variables set and without them.
- KR32: The commit checks read the body of a commit message and not its subject, so a subject alone excuses no removal of a checklist identifier. Red: the body-only commit and range tests failed. Green: the checklist, history, docs and check tests pass.
- KR31: The pre-commit hook runs the record checks only, and the commit-msg hook judges the checklist changes with the commit message through `check.js docs --message <file>`, so a rename or a held item is judged where its message exists. Red: the commit-time rename tests failed. Green: the checklist history and checklist tests pass.
- KR30: A checklist identifier that only the branch carries may be renamed in one commit whose body names the old and new identifiers, whose English changelog names the old identifier and whose new row keeps the state; a closed row may become held in a commit whose body states its Cause. Red: the rename and held range tests failed. Green: the checklist history and checklist tests pass.
- KR29: The term list defines `card`, a rectangle of the layout of a space that is a content card or a window sidebar, `content card`, a card whose one or more tabs hold content as opposed to a window sidebar, and `space`, one arrangement of the cards of a project saved in its projects.json. Red: the card, content card and space term test failed. Green: it passes.
- KR28: The term list defines `sidebar order`, the order of the four sides that the core setting `sidebarOrder` holds, which rejects `dock order` and `edge order`, and `sidebar instance` names `left`, `right`, `top`, `bottom` or `cardId:side`.

- KR26: Record validation accepts technical diagnostics such as invalid pointer found on stack and file-location facts, while retaining discovery-account checks at Markdown and comment boundaries, dates, passive defect subjects and found-while clauses. The owning regression cases and all 120 kit tests pass. This correction is published in the release v0.0.18.

- KR25: CI checks the pushed range with `make check-push`, so it runs the checks of the Makefile instead of the earlier name `records`, and `sok-check commands` checks the target of a make line that also sets a variable.
- KR16: The range check reads each blob once and parses each text once, so a range takes half the time; its peak memory is the large block cache of the macOS allocator and stays.
- KR15: A new checklist line takes no retired identifier, and a renumbering retires the old identifier of an open item as it does for a closed item.
- KR14: A closed checklist item keeps its state unless the commit retires it: `soksak-records` compares the working tree with `HEAD`, and `soksak-records --range <revision range>` judges each commit against its first parent.
- KR24: `sok-check docs` refuses each conflict marker line of a tracked text file with its file and line.
- KR23: The term `stream` states that the host collects the element tree only while a page subscribes to the `elements` stream and the requests of a document region from its attach to its close. Red: the stream term test failed. Green: it passes.
- KR22: The repository tracks the `pnpm-lock.yaml` that `pnpm install` writes, so `make test` leaves no untracked file. Red: `git status --porcelain` printed `?? pnpm-lock.yaml` after `make test`. Green: it prints nothing.
- KR21: The pattern that finds a rejected phrase inside an identifier escapes the regular expression characters of its words, as the main pattern does, so `a.b entry` no longer matches `AxbEntry`. Red: the escape test failed. Green: it passes.
- KR20: The version is 0.0.14, so the release run publishes KR17, KR18, KR19, KR14, KR15 and KR16 as v0.0.14, where the tag v0.0.13 held the release gate.
- KR19: The term list defines element entry, an exposure entry of the kind `element`, and element name, its name, which reject `dom entry` and `dom name`; the term check matches the plural of a rejected phrase that ends in a consonant and `y` with `ies`, so `dom entries` is rejected as well. Red: the term check test and the term test failed. Green: both pass.
- KR18: The term list defines the terms of the mygo host: language host library, framework adapter, framework port, native workbench, native view of the window, native view element, presentation notice, settled presentation, workbench call channel, language table, framework table, baseline host, other host and element tree. Red: the term test failed. Green: it passes.
- KR17: The record check reports each link of a Markdown document whose fragment names no heading of the local Markdown document it targets, with the file, the line and the target, and each such link whose target does not exist; `@soksak/kit-records/records-check` exports the anchor rule as `headingAnchors` and the link reader as `markdownLinks`. Red: the anchor tests failed. Green: they pass.
- KR13: The executable is `sok-check`, and `sok-check commands` checks the names of executables and make targets. Red: `test/commands.test.mjs` failed. Green: it passes.
- KR12: The checks are `soksak-check docs` and `soksak-check events`, the declaration file is `event-sources.json`, and `docs` reports each untracked file. Red: `test/check.test.mjs` failed. Green: it passes.
- KR11: The record check reports a citation of a log of the temporary folder. Red: the new test of `test/records.test.mjs` failed. Green: it passes.
- KR10: The repository is `soksak-app/kit`, and the package is `@soksak/kit`.
- KR9: The record check reports a citation of a log of the local build folder. Red: the new test of `test/records.test.mjs` failed. Green: it passes.
- KR8: A check loads only its own module, and the kit holds no installation step. Red: the new test of `test/check.test.mjs` failed. Green: it passes.
- KR7-1: The release gate job sets up pnpm.
- KR7: The kit is the checks kit with one executable, `soksak-check`, and it holds the census check. Red: `test/check.test.mjs` failed. Green: it passes.
- KR6: The rejected synonym of `drawing` is `presenting state`, so records may state that the host presents a frame, and the version is 0.0.6. Red: the term check test failed. Green: it passes.
- KR5: The term list defines `presentation mode` and `lease`, how the host presents the image of an image region, and the version is 0.0.5. Red: the term test failed. Green: it passes.
- KR4: The term list defines `drawing`, whether the supplier of an image region draws its raster, and the version is 0.0.4. Red: the drawing term test failed. Green: it passes.
- KR3: The term `kit` names a tool that several repositories run in their checks or releases, without the static library of KR2, and the checklist reader accepts a closed item with `Closed:` and a nonempty reason; the version is 0.0.3. Red: both tests failed. Green: both pass.
- KR2: The term list defines `kit` as a repository whose release is a build input that several repositories share, and the version is 0.0.2. Red: `the kit term names a build input that the application does not install` failed. Green: it passes.
- KR1-1: The pre-push hook checks every commit of the pushed ref on the first push to a remote without `main`, where it passed `origin/main..<sha>`, which git refuses. Red: `the first push to a remote without main checks every commit of the pushed ref` failed with `RANGE=origin/main..<sha>`. Green: it passes.
- KR1: The records kit holds the commit message check, the record check, the release gate, the checklist reader and the term list, with their tests, and its release workflow releases the `npm pack` file of the version that `package.json` declares. Red: `the release holds the checks, the checklist reader and the term list, and each command is in it` and `each export names a file of the release` failed on a `package.json` without `bin`, `exports` and `files`. Green: both pass, and `make test` and `make check` pass.

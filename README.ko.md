# Kit

모든 soksak repository가 하나의 실행 파일 `sok-check`로 실행하는 검사다: `commits`(commit message 검사. 공개한 커밋은 그대로 두므로, 범위 검사는 repository 루트의 `kept-commits.txt`가 `<전체 commit id> <이유>`로 적은 공개 커밋을 건너뛴다), `docs`(문서, 주석, 용어 검사. `--range`도 `kept-commits.txt`의 같은 공개 커밋을 건너뛴다), `event source check`(소스와 event catalog의 event source 검사, core 로깅 명세의 event-sources 제목), `release`(release gate), `move-ended-items`(checklist의 끝난 tree를 release의 checklist `docs/features/<release>/features.md`로 옮긴다), `find-checklist-item`(항목의 파일과 줄을 출력한다), `shipped-imports`(shipped module의 상대 import가 release의 파일을 가리키는지 검사), `setup`(checkout을 hook에 맞게 준비한다, 아래). kit은 checklist reader, term 목록 `terms.json`, 그리고 모듈 `github-stub.js`도 담는다. `github-stub.js`의 `startGithubStub(folder)`는 시험의 registry build가 `SOK_GITHUB_API`로 읽는 로컬 GitHub release API를 시작한다. Repository는 이 kit의 release 파일을 `devDependencies`에 pin하고, 이 검사를 hook, 검사, release workflow에서 실행한다.

`sok-check docs`는 commit이 changelog 쌍에서 폐기하지 않는 한, 체크리스트에서 빠지거나 상태가 바뀐 닫힌 항목을 거부한다. working tree는 `HEAD`와 비교하고, `sok-check docs --range <revision range>`는 범위의 각 commit을 첫 parent와 비교하며 push와 CI에서 쓴다. 새 체크리스트 줄은 폐기된 identifier를 쓸 수 없고, renumber는 닫힌 항목처럼 열린 항목의 이전 identifier도 폐기한다. branch에만 있는 identifier는 body가 옛 identifier와 새 identifier를 밝히고 changelog가 옛 identifier를 밝히면 commit 하나로 rename할 수 있고, 닫힌 항목은 body가 Cause를 밝히면 보류(`[!]`)가 될 수 있다. merge가 conflict marker로 남긴 tracked text 파일의 줄도 `file:line: conflict marker`로 거부한다.

- [Checklist](docs/features.ko.md)
- [Changelog](CHANGELOG.ko.md)

```sh
make install-hooks
make test
make check
```

## Checkout 준비

`sok-check setup [repository]`는 clone이나 새 git worktree를 git hook에 맞게 준비하며, core, kit, registry, clubhouse plugin에서 같다. root `node_modules`가 folder이거나, core `scripts/link-install.sh`가 만드는(core F2151) 같은 lockfile의 다른 checkout 설치로의 symbolic link이면 checkout에 설치가 있고, setup은 그 설치를 그대로 두며 pnpm을 실행하지 않는다. 설치가 없는 checkout만 `pnpm install --frozen-lockfile --prefer-offline --ignore-scripts`로 `pnpm-lock.yaml`을 그대로 설치하고, pnpm이 없거나 lockfile이 없거나 manifest와 맞지 않으면 메시지와 함께 exit 1이다. 없는 folder로의 link와, root에 설치가 없을 때 workspace package의 link된 `node_modules`는 경로를 밝혀 거부하고 그대로 둔다. repository에 `.githooks`가 있으면 `core.hooksPath`를 `.githooks`로 지정하고, 두 번째 실행은 아무것도 바꾸지 않는다. Node와, 설치할 때만 pnpm이 필요하므로, kit을 pin한 repository는 아무것도 설치하기 전에 `package.json`이 pin한 release 파일에서 실행한다:

```sh
npx --yes --package "$(node -p 'require("./package.json").devDependencies["@soksak/kit"]')" sok-check setup
```

kit 자신은 `node check.js setup`을 실행한다. hook은 `sok-check`를 `pnpm exec`가 아니라 `node node_modules/@soksak/kit/check.js`처럼 node로 실행한다. workspace에서 `pnpm exec`는 실행 전에 설치를 lockfile에 맞추며, link를 통해 다른 checkout의 설치를 고쳐 쓴다(core F2151).

## Release

`main` push와 pull request는 `.github/workflows/ci.yml`의 검사를 실행하고, push는 아무것도 release하지 않는다. 사람이 로컬에서 확인한 뒤 `gh workflow run release.yml -R soksak-app/kit --ref main`으로 release를 시작한다. 그 run은 같은 검사를 실행하고, release gate는 원격에 tag가 없을 때만 `package.json`이 선언한 version을 release한다.

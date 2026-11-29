import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { startGithubStub } from "../github-stub.js";

async function withFolder(run) {
  const folder = mkdtempSync(join(tmpdir(), "kit-github-stub-"));
  try {
    await run(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

test("the stub lists the tgz files of the releases folder as the assets of page 1, and no later page", async () => {
  await withFolder(async (folder) => {
    mkdirSync(join(folder, "releases"));
    writeFileSync(join(folder, "releases", "b-0.0.1.tgz"), "");
    writeFileSync(join(folder, "releases", "a-0.0.1.tgz"), "");
    writeFileSync(join(folder, "releases", "notes.txt"), "");
    const stub = await startGithubStub(folder);
    try {
      const first = await (await fetch(`${stub.address}/repos/owner/repo/releases?per_page=100&page=1`)).json();
      assert.deepEqual(first, [{ assets: [{ name: "a-0.0.1.tgz", download_count: 1 }, { name: "b-0.0.1.tgz", download_count: 1 }] }]);
      const second = await (await fetch(`${stub.address}/repos/owner/repo/releases?per_page=100&page=2`)).json();
      assert.deepEqual(second, []);
    } finally {
      await stub.close();
    }
  });
});

test("the stub answers 404 to a path outside the releases of a repository", async () => {
  await withFolder(async (folder) => {
    mkdirSync(join(folder, "releases"));
    const stub = await startGithubStub(folder);
    try {
      const response = await fetch(`${stub.address}/repos/owner/repo/tags`);
      assert.equal(response.status, 404);
    } finally {
      await stub.close();
    }
  });
});

test("the stub answers 500 with the reason when the folder has no releases folder", async () => {
  await withFolder(async (folder) => {
    const stub = await startGithubStub(folder);
    try {
      const response = await fetch(`${stub.address}/repos/owner/repo/releases?page=1`);
      assert.equal(response.status, 500);
      assert.match(await response.text(), /ENOENT/);
    } finally {
      await stub.close();
    }
  });
});

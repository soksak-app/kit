// The local GitHub releases API of a registry build in a test. `sok registry build` reads the download counts of each listed
// release from GitHub, and a test sets SOK_GITHUB_API to the address of this server, so the build reads no network and the counts
// are test data (docs/spec/registry.md#build). The server lists the `.tgz` files of `<folder>/releases` as the assets of one release.
import { readdirSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

/**
 * Starts the local GitHub releases API for the folder and resolves with { address, close }. The address is the value of
 * SOK_GITHUB_API. The server reads the folder on each request, so a file added to it after the start is listed. The listing answers
 * page 1 with the assets of each `.tgz` file, each with a download count of 1, and every later page with an empty list; a request
 * outside `/repos/<owner>/<repo>/releases` answers 404, and a folder without `releases` answers 500 with the reason.
 */
export function startGithubStub(folder) {
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (request.method !== "GET" || !/^\/repos\/[^/]+\/[^/]+\/releases$/.test(url.pathname)) {
      response.writeHead(404).end();
      return;
    }
    if (url.searchParams.get("page") !== "1") {
      response.writeHead(200, { "Content-Type": "application/json" }).end("[]");
      return;
    }
    let names;
    try {
      names = readdirSync(join(folder, "releases")).filter((name) => name.endsWith(".tgz")).sort();
    } catch (error) {
      response.writeHead(500).end(String(error.message));
      return;
    }
    const assets = names.map((name) => ({ name, download_count: 1 }));
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify([{ assets }]));
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      const { port } = server.address();
      resolve({
        address: `http://127.0.0.1:${port}`,
        close: () => new Promise((done, fail) => {
          server.closeAllConnections();
          server.close((error) => (error ? fail(error) : done()));
        }),
      });
    });
  });
}

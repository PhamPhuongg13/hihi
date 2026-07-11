import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

const hostingJson = await readFile(".openai/hosting.json", "utf8");

await mkdir("dist/server", { recursive: true });
await mkdir("dist/client", { recursive: true });
await mkdir("dist/public", { recursive: true });
await mkdir("dist/.openai", { recursive: true });

await writeFile("dist/.openai/hosting.json", hostingJson);
await copyFile("index.html", "dist/index.html");
await copyFile("main.js", "dist/main.js");
await copyFile("styles.css", "dist/styles.css");
await copyFile("index.html", "dist/client/index.html");
await copyFile("main.js", "dist/client/main.js");
await copyFile("styles.css", "dist/client/styles.css");
await copyFile("index.html", "dist/public/index.html");
await copyFile("main.js", "dist/public/main.js");
await copyFile("styles.css", "dist/public/styles.css");
await writeFile(
  "dist/server/index.js",
  `export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/") {
      url.pathname = "/index.html";
      request = new Request(url, request);
    }

    if (env && env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("VeriAir Dashboard is deployed, but static assets are not available.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  },
};
`,
);

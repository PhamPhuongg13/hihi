import { mkdir, readFile, writeFile } from "node:fs/promises";

const indexHtml = await readFile("index.html", "utf8");
const mainJs = await readFile("main.js", "utf8");
const hostingJson = await readFile(".openai/hosting.json", "utf8");

await mkdir("dist/server", { recursive: true });
await mkdir("dist/.openai", { recursive: true });

await writeFile("dist/.openai/hosting.json", hostingJson);
await writeFile(
  "dist/server/index.js",
  `const files = {
  "/": {
    type: "text/html; charset=utf-8",
    body: ${JSON.stringify(indexHtml)},
  },
  "/index.html": {
    type: "text/html; charset=utf-8",
    body: ${JSON.stringify(indexHtml)},
  },
  "/main.js": {
    type: "text/javascript; charset=utf-8",
    body: ${JSON.stringify(mainJs)},
  },
};

module.exports = {
  async fetch(request) {
    const url = new URL(request.url);
    const file = files[url.pathname] || files["/"];

    return new Response(file.body, {
      headers: {
        "content-type": file.type,
        "cache-control": "public, max-age=60",
      },
    });
  },
};
`,
);

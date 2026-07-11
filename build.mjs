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

function getFile(pathname) {
  return files[pathname] || files["/"];
}

export default async function handler(request, response) {
  const requestUrl = request.url || "/";
  const pathname = requestUrl.startsWith("http")
    ? new URL(requestUrl).pathname
    : new URL(requestUrl, "https://veriair.local").pathname;
  const file = getFile(pathname);
  const headers = {
    "content-type": file.type,
    "cache-control": "public, max-age=60",
  };

  if (response && typeof response.writeHead === "function") {
    response.writeHead(200, headers);
    response.end(file.body);
    return;
  }

  return new Response(file.body, { headers });
}
`,
);

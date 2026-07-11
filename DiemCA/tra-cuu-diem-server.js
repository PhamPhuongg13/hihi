const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 5174);
const LOCAL_HOST = "127.0.0.1";
const HOST = "https://hvannd.edu.vn";
const OFFICIAL_PAGE = `${HOST}/tra-cuu-diem-tuyen-sinh`;

const sessions = new Map();

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

function sendJson(res, status, payload) {
  send(res, status, JSON.stringify(payload), {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
}

function parseCookies(header = "") {
  return Object.fromEntries(
    header
      .split(";")
      .map((part) => part.trim().split("="))
      .filter(([key, value]) => key && value)
      .map(([key, ...value]) => [key, value.join("=")]),
  );
}

function cookieHeader(jar) {
  return Object.entries(jar)
    .map(([key, value]) => `${key}=${value}`)
    .join("; ");
}

function mergeSetCookie(jar, headers) {
  const setCookie = headers.getSetCookie ? headers.getSetCookie() : headers.get("set-cookie")?.split(/,(?=[^;]+?=)/g);
  (setCookie || []).forEach((line) => {
    const [pair] = line.split(";");
    const index = pair.indexOf("=");
    if (index > 0) {
      jar[pair.slice(0, index)] = pair.slice(index + 1);
    }
  });
}

function getSession(req, res) {
  const cookies = parseCookies(req.headers.cookie || "");
  let id = cookies.hvannd_tool_session;

  if (!id || !sessions.has(id)) {
    id = crypto.randomUUID();
    sessions.set(id, { jar: {}, csrf: "" });
    res.setHeader("Set-Cookie", `hvannd_tool_session=${id}; HttpOnly; SameSite=Lax; Path=/`);
  }

  return sessions.get(id);
}

async function remote(session, url, options = {}) {
  const headers = {
    Accept: "application/json, text/plain, */*",
    Referer: OFFICIAL_PAGE,
    "User-Agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36",
    ...(options.headers || {}),
  };

  const cookie = cookieHeader(session.jar);
  if (cookie) headers.Cookie = cookie;

  const response = await fetch(url, { ...options, headers });
  mergeSetCookie(session.jar, response.headers);
  return response;
}

function extractCsrf(html) {
  return html.match(/data-csrf="([^"]+)"/)?.[1] || "";
}

async function initSession(session) {
  const response = await remote(session, OFFICIAL_PAGE, { headers: { Accept: "text/html" } });
  const html = await response.text();
  session.csrf = extractCsrf(html);
  return session.csrf;
}

async function handleApi(req, res, session, url) {
  if (!session.csrf) {
    await initSession(session);
  }

  if (url.pathname === "/api/years") {
    const response = await remote(session, `${HOST}/tra-cuu-diem/years`);
    return send(res, response.status, await response.text(), {
      "Content-Type": response.headers.get("content-type") || "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
  }

  if (url.pathname === "/api/exams") {
    const year = url.searchParams.get("year") || "";
    const response = await remote(session, `${HOST}/tra-cuu-diem/exams-by-year?year=${encodeURIComponent(year)}`);
    return send(res, response.status, await response.text(), {
      "Content-Type": response.headers.get("content-type") || "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
  }

  if (url.pathname === "/api/captcha") {
    const response = await remote(session, `${HOST}/tra-cuu-diem/captcha?t=${Date.now()}`, {
      headers: { Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8" },
    });
    const image = Buffer.from(await response.arrayBuffer());
    return send(res, response.status, image, {
      "Content-Type": response.headers.get("content-type") || "image/png",
      "Cache-Control": "no-store",
    });
  }

  if (url.pathname === "/api/lookup" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", async () => {
      const params = new URLSearchParams(body);
      if (session.csrf) params.set("_token", session.csrf);

      try {
        const response = await remote(session, `${HOST}/tra-cuu-diem/lookup`, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-CSRF-TOKEN": session.csrf,
            "X-Requested-With": "XMLHttpRequest",
          },
          body: params,
        });

        const text = await response.text();
        if (response.status === 419 || response.status === 403) {
          session.csrf = "";
        }

        send(res, response.status, text, {
          "Content-Type": response.headers.get("content-type") || "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
      } catch (error) {
        sendJson(res, 502, { success: false, message: error.message });
      }
    });
    return;
  }

  sendJson(res, 404, { success: false, message: "Not found" });
}

const server = http.createServer(async (req, res) => {
  const session = getSession(req, res);
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, session, url);
      return;
    }

    const file = path.join(__dirname, "tra-cuu-diem.html");
    send(res, 200, fs.readFileSync(file), { "Content-Type": "text/html; charset=utf-8" });
  } catch (error) {
    sendJson(res, 500, { success: false, message: error.message });
  }
});

server.listen(PORT, LOCAL_HOST, () => {
  console.log(`Tra cuu diem tool: http://localhost:${PORT}`);
});

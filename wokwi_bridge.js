const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

const WEB_PORT = Number(process.env.PORT || 8787);
const SERIAL_URL = process.env.WOKWI_SERIAL_URL || "rfc2217://localhost:4000";
const DEBUG_SERIAL = process.env.DEBUG_SERIAL === "1";
const ROOT = __dirname;

const clients = new Set();
let serialStatus = { connected: false, message: "Waiting for Wokwi" };
let lastPacketAt = 0;

function parseSerialUrl(url) {
  const parsed = new URL(url);
  return {
    host: parsed.hostname || "localhost",
    port: Number(parsed.port || 4000),
  };
}

function sse(event, data) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function broadcast(event, data) {
  const payload = sse(event, data);
  for (const response of clients) {
    response.write(payload);
  }
}

function setSerialStatus(connected, message) {
  serialStatus = { connected, message };
  broadcast("status", serialStatus);
}

function publishPacket(packet) {
  lastPacketAt = Date.now();
  broadcast("packet", packet);
}

function secondsSinceLastPacket() {
  if (!lastPacketAt) return Number.POSITIVE_INFINITY;
  return (Date.now() - lastPacketAt) / 1000;
}

function calculateAqi(pm25, co2) {
  let aqi = Math.round(pm25 * 1.65);
  if (co2 > 1000) aqi += 22;
  return Math.max(0, Math.min(aqi, 200));
}

function makeDemoPacket() {
  const tick = Date.now() / 7000;
  const pm25 = Math.round(35 + 18 * Math.sin(tick));
  const co2 = Math.round(780 + 170 * Math.sin(tick / 1.7 + 1.2));
  const temperature = Number((30.5 + 1.8 * Math.sin(tick / 2.1)).toFixed(1));
  const humidity = Number((67 + 7 * Math.sin(tick / 1.4 + 0.8)).toFixed(1));
  const aqi = calculateAqi(pm25, co2);

  return {
    deviceId: "VA-FAC-A01",
    pm25,
    co2,
    temperature,
    humidity,
    aqi,
    status: aqi <= 50 ? "Good" : aqi <= 100 ? "Moderate" : "Unhealthy",
    alert: pm25 > 75 || co2 > 1000,
    source: "demo",
  };
}

function stripTelnetCommands(buffer, socket) {
  const output = [];

  for (let i = 0; i < buffer.length; i += 1) {
    const byte = buffer[i];
    if (byte !== 255) {
      output.push(byte);
      continue;
    }

    const command = buffer[i + 1];
    const option = buffer[i + 2];

    if ([251, 252, 253, 254].includes(command) && option !== undefined) {
      if (command === 253) socket.write(Buffer.from([255, 252, option]));
      if (command === 251) socket.write(Buffer.from([255, 254, option]));
      i += 2;
      continue;
    }

    if (command === 250) {
      i += 2;
      while (i < buffer.length - 1 && !(buffer[i] === 255 && buffer[i + 1] === 240)) {
        i += 1;
      }
      i += 1;
      continue;
    }

    i += 1;
  }

  return Buffer.from(output).toString("utf8");
}

function connectWokwiSerial() {
  const { host, port } = parseSerialUrl(SERIAL_URL);
  console.log(`Connecting to Wokwi serial: ${SERIAL_URL}`);

  const socket = net.createConnection({ host, port });
  socket.setKeepAlive(true);
  socket.setTimeout(0);

  let carry = "";

  socket.on("connect", () => {
    console.log("Connected to Wokwi serial");
    setSerialStatus(true, "Wokwi stream");
  });

  socket.on("data", (buffer) => {
    carry += stripTelnetCommands(buffer, socket);
    const lines = carry.split(/\r?\n/);
    carry = lines.pop() || "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("{") || !line.endsWith("}")) {
        if (line && DEBUG_SERIAL) console.log(`Wokwi serial line ignored: ${line}`);
        continue;
      }

      try {
        const packet = JSON.parse(line);
        packet.source = "wokwi";
        if (DEBUG_SERIAL) console.log("Wokwi packet:", packet);
        setSerialStatus(true, "Wokwi stream");
        publishPacket(packet);
      } catch (error) {
        console.log(`Ignored invalid JSON from Wokwi: ${line}`);
      }
    }
  });

  socket.on("error", (error) => {
    console.log(`Waiting for Wokwi serial: ${error.message}`);
  });

  socket.on("close", () => {
    setSerialStatus(false, "Waiting for Wokwi");
    setTimeout(connectWokwiSerial, 1500);
  });
}

function publishDemoWhenSerialIsSilent() {
  setInterval(() => {
    if (secondsSinceLastPacket() > 5) {
      setSerialStatus(true, "Demo stream");
      publishPacket(makeDemoPacket());
    }
  }, 3000);
}

function contentType(filePath) {
  const ext = path.extname(filePath);
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  if (ext === ".js") return "text/javascript; charset=utf-8";
  if (ext === ".json") return "application/json; charset=utf-8";
  return "application/octet-stream";
}

function serveStatic(request, response) {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(ROOT, pathname));

  if (!filePath.startsWith(ROOT)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }

    response.writeHead(200, {
      "access-control-allow-origin": "*",
      "cache-control": "no-store",
      "content-type": contentType(filePath),
    });
    response.end(data);
  });
}

const server = http.createServer((request, response) => {
  if (request.url === "/events") {
    response.writeHead(200, {
      "access-control-allow-origin": "*",
      "cache-control": "no-store",
      connection: "keep-alive",
      "content-type": "text/event-stream",
    });
    response.write(sse("status", serialStatus));
    clients.add(response);
    request.on("close", () => clients.delete(response));
    return;
  }

  serveStatic(request, response);
});

connectWokwiSerial();
publishDemoWhenSerialIsSilent();

server.listen(WEB_PORT, "localhost", () => {
  console.log(`VeriAir dashboard: http://localhost:${WEB_PORT}`);
});

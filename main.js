const state = {
  zoomHours: 24,
  thresholds: {
    pm25: 75,
    co2: 1000,
  },
  metrics: {
    aqi: 0,
    pm25: 0,
    co2: 0,
    temperature: 0,
    humidity: 0,
  },
  sensors: [
    { id: "Wokwi ESP32", device: "VA-FAC-A01", location: "Wokwi Simulator", status: "Offline", lastSeen: "waiting", pm25: 0, co2: 0, uptime: "-" },
  ],
  alerts: [],
  report: {
    id: "VR-001",
    generated: "10 Jul 2026",
    hash: "0xA92f17cD48fB5C7841d97c35bD0287e19E4",
    block: 125981,
    timestamp: "12:30 PM",
  },
  chartData: [],
  stream: {
    connected: false,
    source: null,
    lastPacketAt: null,
  },
};

const titles = {
  dashboard: ["Dashboard", "Realtime environmental monitoring for factory and industrial sites."],
  sensors: ["Sensors", "Device health and station-level measurements."],
  alerts: ["Alerts", "Threshold violations and incident detail."],
  reports: ["Reports", "Generate PDF-ready environmental compliance exports."],
  verification: ["Verification", "Confirm report integrity with blockchain proof."],
  settings: ["Settings", "Configure limits used by alerting and demo flow."],
};

const icons = {
  online: '<span class="badge good">Online</span>',
  offline: '<span class="badge offline">Offline</span>',
  warning: '<span class="badge warn">Warning</span>',
  critical: '<span class="badge critical">Critical</span>',
};

const el = {
  navButtons: document.querySelectorAll("[data-view-target]"),
  views: document.querySelectorAll(".view"),
  pageTitle: document.getElementById("pageTitle"),
  pageSubtitle: document.getElementById("pageSubtitle"),
  aqiCard: document.getElementById("aqiCard"),
  aqiValue: document.getElementById("aqiValue"),
  aqiStatus: document.getElementById("aqiStatus"),
  pm25Value: document.getElementById("pm25Value"),
  co2Value: document.getElementById("co2Value"),
  tempValue: document.getElementById("tempValue"),
  humidityValue: document.getElementById("humidityValue"),
  sensorRows: document.getElementById("sensorRows"),
  sensorDetailRows: document.getElementById("sensorDetailRows"),
  alertRows: document.getElementById("alertRows"),
  alertDetail: document.getElementById("alertDetail"),
  blockNumber: document.getElementById("blockNumber"),
  verifiedTime: document.getElementById("verifiedTime"),
  latestHash: document.getElementById("latestHash"),
  reportHash: document.getElementById("reportHash"),
  verifyResult: document.getElementById("verifyResult"),
  verifyBadge: document.getElementById("verifyBadge"),
  reportId: document.getElementById("reportId"),
  verificationQr: document.getElementById("verificationQr"),
  qrPayload: document.getElementById("qrPayload"),
  chart: document.getElementById("airChart"),
  tooltip: document.getElementById("chartTooltip"),
  toast: document.getElementById("toast"),
  lastPacket: document.getElementById("lastPacket"),
  streamState: document.getElementById("streamState"),
};

let qrInstance = null;
let browserDemoTimer = null;

function initChartData() {
  state.chartData = [];
}

function getAqiStatus(aqi) {
  if (aqi <= 50) return { label: "Good", color: "#0f9f6e" };
  if (aqi <= 100) return { label: "Moderate", color: "#d59a00" };
  if (aqi <= 150) return { label: "Unhealthy", color: "#e56a2c" };
  return { label: "Hazardous", color: "#d9364f" };
}

function renderMetrics() {
  const status = getAqiStatus(state.metrics.aqi);
  el.aqiCard.style.setProperty("--status-color", status.color);
  el.aqiValue.textContent = state.metrics.aqi;
  el.aqiStatus.textContent = status.label;
  el.pm25Value.textContent = state.metrics.pm25;
  el.co2Value.textContent = state.metrics.co2;
  el.tempValue.textContent = state.metrics.temperature;
  el.humidityValue.textContent = state.metrics.humidity;
  el.blockNumber.textContent = `#${state.report.block}`;
  el.verifiedTime.textContent = state.report.timestamp;
  el.latestHash.textContent = state.report.hash;
  el.reportHash.textContent = state.report.hash;
}

function renderSensors() {
  el.sensorRows.innerHTML = state.sensors
    .slice(0, 3)
    .map(
      (sensor) => `
        <tr>
          <td><strong>${sensor.id}</strong></td>
          <td>${sensor.status === "Online" ? icons.online : icons.offline}</td>
          <td>${sensor.lastSeen}</td>
        </tr>
      `,
    )
    .join("");

  el.sensorDetailRows.innerHTML = state.sensors
    .map(
      (sensor) => `
        <tr>
          <td><strong>${sensor.device}</strong></td>
          <td>${sensor.location}</td>
          <td>${sensor.status === "Online" ? icons.online : icons.offline}</td>
          <td>${sensor.pm25 || "-"} ug/m3</td>
          <td>${sensor.co2 || "-"} ppm</td>
          <td>${sensor.uptime}</td>
        </tr>
      `,
    )
    .join("");
}

function severityBadge(severity) {
  return severity === "Critical" ? icons.critical : icons.warning;
}

function renderAlerts(selected = state.alerts[0]) {
  if (!selected) {
    el.alertRows.innerHTML = `
      <tr>
        <td colspan="3">No threshold violations from Wokwi yet.</td>
      </tr>
    `;
    el.alertDetail.innerHTML = `
      <div class="detail-row"><span>Status</span><strong>Waiting for live packets</strong></div>
    `;
    return;
  }

  el.alertRows.innerHTML = state.alerts
    .map(
      (alert, index) => `
        <tr>
          <td>${alert.time}</td>
          <td><button class="btn" style="min-height: 32px; padding: 0 10px" data-alert-index="${index}" type="button">${alert.type}</button></td>
          <td>${severityBadge(alert.severity)}</td>
        </tr>
      `,
    )
    .join("");

  el.alertDetail.innerHTML = `
    <div class="detail-row"><span>Alert Type</span><strong>${selected.type} exceeded threshold</strong></div>
    <div class="detail-row"><span>Current</span><strong>${selected.current}</strong></div>
    <div class="detail-row"><span>Threshold</span><strong>${selected.threshold}</strong></div>
    <div class="detail-row"><span>Status</span><strong>${severityBadge(selected.severity)}</strong></div>
  `;
}

function renderVerification(id = state.report.id) {
  const verified = id.trim().toUpperCase() === state.report.id;
  el.verifyBadge.className = `badge ${verified ? "good" : "critical"}`;
  el.verifyBadge.textContent = verified ? "Verified" : "Not Found";
  el.verifyResult.innerHTML = `
    <div class="detail-row"><span>Report ID</span><strong>${id || "-"}</strong></div>
    <div class="detail-row"><span>Generated</span><strong>${verified ? state.report.generated : "-"}</strong></div>
    <div class="detail-row"><span>Hash</span><strong class="hash">${verified ? state.report.hash : "No matching hash"}</strong></div>
    <div class="detail-row"><span>Blockchain Status</span><strong>${verified ? "Verified" : "Unavailable"}</strong></div>
    <div class="detail-row"><span>Block</span><strong>${verified ? state.report.block : "-"}</strong></div>
  `;
  renderQrCode();
}

function getVerificationPayload() {
  const params = new URLSearchParams({
    report: state.report.id,
    hash: state.report.hash,
    chain: "polygon",
    block: String(state.report.block),
  });

  return `https://verify.veriair.local/report?${params.toString()}`;
}

function renderQrCode() {
  const payload = getVerificationPayload();
  el.qrPayload.textContent = payload;

  if (!window.QRCode) {
    el.verificationQr.textContent = "QR library not loaded";
    return;
  }

  el.verificationQr.innerHTML = "";
  qrInstance = new QRCode(el.verificationQr, {
    text: payload,
    width: 168,
    height: 168,
    colorDark: "#111827",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.M,
  });
}

function drawChart() {
  const ctx = el.chart.getContext("2d");
  const width = el.chart.width;
  const height = el.chart.height;
  const pad = { top: 24, right: 34, bottom: 44, left: 48 };
  const visible = state.chartData.slice(-state.zoomHours);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  const xStep = plotWidth / Math.max(visible.length - 1, 1);
  const pmMax = Math.max(90, ...visible.map((point) => point.pm25));
  const co2Max = Math.max(1200, ...visible.map((point) => point.co2));

  ctx.strokeStyle = "#dbe3ec";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#627284";
  ctx.font = "12px Inter, sans-serif";

  for (let i = 0; i <= 4; i += 1) {
    const y = pad.top + (plotHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(width - pad.right, y);
    ctx.stroke();
    ctx.fillText(String(Math.round(pmMax - (pmMax / 4) * i)), 8, y + 4);
  }

  function yFor(value, max) {
    return pad.top + plotHeight - (value / max) * plotHeight;
  }

  function drawLine(key, color, max) {
    ctx.beginPath();
    visible.forEach((point, index) => {
      const x = pad.left + index * xStep;
      const y = yFor(point[key], max);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.stroke();

    visible.forEach((point, index) => {
      const x = pad.left + index * xStep;
      const y = yFor(point[key], max);
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  }

  drawLine("co2", "#0f8fa8", co2Max);
  drawLine("pm25", "#e56a2c", pmMax);

  ctx.fillStyle = "#17212b";
  ctx.font = "700 13px Inter, sans-serif";
  ctx.fillText("PM2.5", pad.left, 18);
  ctx.fillStyle = "#0f8fa8";
  ctx.fillText("CO2", pad.left + 70, 18);

  ctx.fillStyle = "#627284";
  ctx.font = "12px Inter, sans-serif";
  visible.forEach((point, index) => {
    if (index % Math.ceil(visible.length / 6) === 0 || index === visible.length - 1) {
      const x = pad.left + index * xStep;
      ctx.fillText(`${point.time.getHours()}:00`, x - 14, height - 16);
    }
  });

  el.chart.dataset.points = JSON.stringify(
    visible.map((point, index) => ({
      x: pad.left + index * xStep,
      pmY: yFor(point.pm25, pmMax),
      co2Y: yFor(point.co2, co2Max),
      time: `${point.time.getHours()}:00`,
      pm25: point.pm25,
      co2: point.co2,
    })),
  );
}

function applyRealtimePacket(packet) {
  const pm25 = Number(packet.pm25);
  const co2 = Number(packet.co2);
  const temperature = Number(packet.temperature);
  const humidity = Number(packet.humidity);
  const aqi = Number(packet.aqi);

  if (![pm25, co2, temperature, humidity, aqi].every(Number.isFinite)) {
    return;
  }

  state.metrics = {
    aqi,
    pm25,
    co2,
    temperature,
    humidity,
  };

  state.sensors[0].device = packet.deviceId || state.sensors[0].device;
  state.sensors[0].pm25 = pm25;
  state.sensors[0].co2 = co2;
  state.sensors[0].lastSeen = "just now";
  state.sensors[0].status = "Online";

  const now = new Date();
  state.chartData.push({ time: now, pm25, co2 });
  state.chartData = state.chartData.slice(-24);
  state.stream.lastPacketAt = now;
  updateStreamState(true, packet.source === "demo" ? "Demo stream" : "Wokwi stream");
  el.lastPacket.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  if (pm25 > state.thresholds.pm25 || co2 > state.thresholds.co2) {
    const isPm = pm25 > state.thresholds.pm25;
    const alert = {
      time: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      type: isPm ? "PM2.5 High" : "CO2 High",
      severity: isPm && pm25 > state.thresholds.pm25 * 1.3 ? "Critical" : "Warning",
      current: isPm ? pm25 : co2,
      threshold: isPm ? state.thresholds.pm25 : state.thresholds.co2,
    };
    state.alerts.unshift(alert);
    state.alerts = state.alerts.slice(0, 7);
    showToast(`${alert.type}: ${alert.current} exceeded ${alert.threshold}`);
  }

  renderAll();
}

function simulateAlertPacket() {
  applyRealtimePacket({
    deviceId: "VA-FAC-A01",
    pm25: Math.max(112, state.thresholds.pm25 + 38),
    co2: Math.max(1180, state.thresholds.co2 + 180),
    temperature: 33.4,
    humidity: 71.2,
    aqi: 185,
    status: "Hazardous",
    alert: true,
    source: "demo",
  });
  switchView("alerts");
}

function makeBrowserDemoPacket() {
  const tick = Date.now() / 7000;
  const pm25 = Math.round(35 + 18 * Math.sin(tick));
  const co2 = Math.round(780 + 170 * Math.sin(tick / 1.7 + 1.2));
  const temperature = Number((30.5 + 1.8 * Math.sin(tick / 2.1)).toFixed(1));
  const humidity = Number((67 + 7 * Math.sin(tick / 1.4 + 0.8)).toFixed(1));
  const aqi = Math.min(200, Math.max(0, Math.round(pm25 * 1.65) + (co2 > state.thresholds.co2 ? 22 : 0)));

  return {
    deviceId: "VA-FAC-A01",
    pm25,
    co2,
    temperature,
    humidity,
    aqi,
    status: aqi <= 50 ? "Good" : aqi <= 100 ? "Moderate" : "Unhealthy",
    alert: pm25 > state.thresholds.pm25 || co2 > state.thresholds.co2,
    source: "demo",
  };
}

function startBrowserDemoStream() {
  if (browserDemoTimer) return;
  applyRealtimePacket(makeBrowserDemoPacket());
  browserDemoTimer = window.setInterval(() => applyRealtimePacket(makeBrowserDemoPacket()), 3000);
}

function updateStreamState(connected, label) {
  state.stream.connected = connected;
  el.streamState.textContent = label;
  el.streamState.className = `live-dot ${connected ? "" : "offline"}`;
}

function connectWokwiStream() {
  if (!window.EventSource) {
    updateStreamState(false, "Browser has no SSE");
    showToast("This browser does not support EventSource.");
    return;
  }

  const eventsUrl = window.location.protocol === "file:" ? "http://localhost:8787/events" : "/events";
  const source = new EventSource(eventsUrl);
  state.stream.source = source;
  updateStreamState(false, "Connecting");

  source.addEventListener("open", () => {
    updateStreamState(true, "Wokwi stream");
  });

  source.addEventListener("packet", (event) => {
    try {
      if (browserDemoTimer) {
        window.clearInterval(browserDemoTimer);
        browserDemoTimer = null;
      }
      applyRealtimePacket(JSON.parse(event.data));
    } catch (error) {
      console.error("Invalid Wokwi packet", error);
    }
  });

  source.addEventListener("status", (event) => {
    const status = JSON.parse(event.data);
    updateStreamState(Boolean(status.connected), status.message || "Wokwi stream");
  });

  source.addEventListener("error", () => {
    updateStreamState(false, "Bridge offline");
    startBrowserDemoStream();
  });

  window.setTimeout(() => {
    if (!state.stream.lastPacketAt) {
      startBrowserDemoStream();
    }
  }, 5000);
}

function generateHash() {
  const alphabet = "0123456789abcdef";
  let hash = "0x";
  for (let i = 0; i < 40; i += 1) {
    hash += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return hash;
}

function generateReport(type = "Daily") {
  const now = new Date();
  state.report.hash = generateHash();
  state.report.block += 1;
  state.report.timestamp = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  state.report.generated = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  showToast(`${type} report generated. Hash stored on Polygon block #${state.report.block}.`);
  renderAll();
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.style.display = "block";
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    el.toast.style.display = "none";
  }, 3200);
}

function switchView(viewId) {
  el.navButtons.forEach((button) => button.classList.toggle("active", button.dataset.viewTarget === viewId));
  el.views.forEach((view) => view.classList.toggle("active", view.id === viewId));
  el.pageTitle.textContent = titles[viewId][0];
  el.pageSubtitle.textContent = titles[viewId][1];
}

function bindEvents() {
  el.navButtons.forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.viewTarget));
  });

  document.querySelectorAll("[data-zoom]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-zoom]").forEach((zoomButton) => zoomButton.classList.remove("active"));
      button.classList.add("active");
      state.zoomHours = Number(button.dataset.zoom);
      drawChart();
    });
  });

  document.getElementById("simulateSpike").addEventListener("click", simulateAlertPacket);
  document.getElementById("exportReport").addEventListener("click", () => generateReport("Daily"));

  document.querySelectorAll(".report-btn").forEach((button) => {
    button.addEventListener("click", () => generateReport(button.dataset.type));
  });

  document.getElementById("verifyForm").addEventListener("submit", (event) => {
    event.preventDefault();
    renderVerification(el.reportId.value);
    showToast("Verification check complete.");
  });

  document.getElementById("settingsForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.thresholds.pm25 = Number(document.getElementById("pmThreshold").value);
    state.thresholds.co2 = Number(document.getElementById("co2Threshold").value);
    showToast("Thresholds saved for the realtime alert engine.");
  });

  el.alertRows.addEventListener("click", (event) => {
    const button = event.target.closest("[data-alert-index]");
    if (!button) return;
    renderAlerts(state.alerts[Number(button.dataset.alertIndex)]);
  });

  el.chart.addEventListener("mousemove", (event) => {
    const rect = el.chart.getBoundingClientRect();
    const scaleX = el.chart.width / rect.width;
    const x = (event.clientX - rect.left) * scaleX;
    const points = JSON.parse(el.chart.dataset.points || "[]");
    const closest = points.reduce((best, point) => (Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best), points[0]);
    if (!closest) return;
    el.tooltip.style.display = "block";
    el.tooltip.style.left = `${Math.min(rect.width - 180, Math.max(8, event.clientX - rect.left + 12))}px`;
    el.tooltip.style.top = `${Math.max(8, event.clientY - rect.top - 64)}px`;
    el.tooltip.innerHTML = `
      <div>${closest.time}</div>
      <div style="color:#e56a2c">PM2.5: ${closest.pm25} ug/m3</div>
      <div style="color:#0f8fa8">CO2: ${closest.co2} ppm</div>
    `;
  });

  el.chart.addEventListener("mouseleave", () => {
    el.tooltip.style.display = "none";
  });

  window.addEventListener("resize", drawChart);
}

function renderAll() {
  renderMetrics();
  renderSensors();
  renderAlerts();
  renderVerification(el.reportId.value || state.report.id);
  drawChart();
}

initChartData();
bindEvents();
renderAll();
connectWokwiStream();

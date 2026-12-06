// ==========================================
// SysPet - Monitoring Page
// Live System Metrics
// ==========================================

const API_URL = "/api/metrics";
const REFRESH_INTERVAL = 5000;

const elements = {
    cpu: document.getElementById("cpu-value"),
    ram: document.getElementById("ram-value"),
    disk: document.getElementById("disk-value"),
    zombies: document.getElementById("zombie-value"),

    cpuBar: document.getElementById("cpu-bar"),
    ramBar: document.getElementById("ram-bar"),
    diskBar: document.getElementById("disk-bar"),

    status: document.getElementById("connection-status"),
    lastUpdate: document.getElementById("last-update")
};

function updateMetric(element, value, suffix = "") {
    if (!element) return;

    const number = Number(value);

    if (!Number.isFinite(number)) return;

    element.textContent = number.toFixed(2) + suffix;
}

function updateBar(element, value) {
    if (!element) return;

    const number = Number(value);

    if (!Number.isFinite(number)) return;

    element.style.width =
        Math.max(0, Math.min(100, number)) + "%";
}

async function loadMetrics() {
    try {
        const response = await fetch(API_URL);

        if (!response.ok) {
            throw new Error("Metrics API error: " + response.status);
        }

        const metrics = await response.json();

        updateMetric(elements.cpu, metrics.CPU, "%");
        updateMetric(elements.ram, metrics.RAM, "%");
        updateMetric(elements.disk, metrics.Disk, "%");
        updateMetric(elements.zombies, metrics.Zombie_Count);

        updateBar(elements.cpuBar, metrics.CPU);
        updateBar(elements.ramBar, metrics.RAM);
        updateBar(elements.diskBar, metrics.Disk);

        if (elements.status) {
            elements.status.textContent = "Connected";
            elements.status.classList.add("connected");
        }

        if (elements.lastUpdate) {
            elements.lastUpdate.textContent =
                "Last update: " + new Date().toLocaleTimeString();
        }

    } catch (error) {
        console.error("Monitoring error:", error);

        if (elements.status) {
            elements.status.textContent = "Connection Error";
            elements.status.classList.remove("connected");
        }
    }
}

loadMetrics();
setInterval(loadMetrics, REFRESH_INTERVAL);

console.log("SysPet Monitoring initialized!");

// ==========================================
// SysPet - System Reports
// Fetches and displays the latest system report
// ==========================================

const REPORT_URL = "/api/report";

const refreshButton = document.getElementById("refresh-report");
const errorMessage = document.getElementById("report-error");
const connectionStatus = document.getElementById("report-connection");

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function formatNumber(value) {
    const number = Number(value);

    return Number.isFinite(number) ? number.toFixed(2) : "--";
}

function formatBytes(bytes) {
    const number = Number(bytes);

    if (!Number.isFinite(number)) return "--";

    if (number < 1024) {
        return `${number.toFixed(0)} B`;
    }

    if (number < 1024 * 1024) {
        return `${(number / 1024).toFixed(2)} KB`;
    }

    if (number < 1024 * 1024 * 1024) {
        return `${(number / (1024 * 1024)).toFixed(2)} MB`;
    }

    return `${(number / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function parseReportTime(value) {
    if (!value) return NaN;

    return Date.parse(value.replace(" ", "T"));
}

function updateCoverage(data) {
    const start = parseReportTime(data.startTime);
    const end = parseReportTime(data.endTime);

    const badge = document.getElementById("coverage-badge");

    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
        setText("report-times", "Time range unavailable");
        setText("coverage-message", "The report time range could not be calculated.");

        if (badge) {
            badge.textContent = "Unknown";
            badge.className = "";
        }

        return;
    }

    const durationMinutes = (end - start) / 60000;
    const actualMinutes = Math.floor(durationMinutes);
    const hours = Math.floor(actualMinutes / 60);
    const minutes = actualMinutes % 60;

    const durationText = hours > 0
        ? `${hours} hour(s), ${minutes} minute(s)`
        : `${minutes} minute(s)`;

    setText(
        "report-times",
        `${data.startTime}  →  ${data.endTime}  |  Actual coverage: ${durationText}`
    );

    const isComplete = durationMinutes >= 60;

    if (badge) {
        badge.textContent = isComplete ? "Complete" : "Partial Data";
        badge.className = isComplete ? "complete" : "partial";
    }

    setText(
        "coverage-message",
        isComplete
            ? "The report contains at least 60 minutes of collected system data."
            : `The report currently contains about ${durationText} of data. It does not cover the full 60-minute period yet.`
    );
}

// Pet memory (bonus): the worst day of the week, from /api/memory.
async function loadWeekdayMemory() {
    try {
        const response = await fetch("/api/memory");

        if (!response.ok) {
            throw new Error(`Server returned HTTP ${response.status}`);
        }

        const data = await response.json();
        const worst = data.worstDay;

        if (!worst) {
            throw new Error("No weekday history yet.");
        }

        setText("worst-day", worst.day);
        setText("worst-day-detail", `${formatNumber(worst.averageCpu)}% average CPU`);
        setText("memory-readings", `${data.sampleCount} readings`);
        setText(
            "memory-note",
            data.daysCovered > 1 && data.nextWorst
                ? `${data.daysCovered} days of history. Next worst: ${data.nextWorst.day} at ${formatNumber(data.nextWorst.averageCpu)}%.`
                : "One day of history so far, so this is today."
        );
    } catch (error) {
        console.error("Weekday memory error:", error);
        setText("worst-day", "--");
        setText("worst-day-detail", "No history yet");
        setText("memory-readings", "--");
        setText("memory-note", "Fatosa has not seen a full day of readings yet.");
    }
}

async function loadReport() {
    if (refreshButton) {
        refreshButton.disabled = true;
        refreshButton.textContent = "Loading...";
    }

    if (errorMessage) {
        errorMessage.textContent = "";
        errorMessage.classList.remove("visible");
    }

    try {
        const response = await fetch(REPORT_URL);

        if (!response.ok) {
            throw new Error(`Server returned HTTP ${response.status}`);
        }

        const data = await response.json();

        if (data.status !== "available" || !data.metrics) {
            throw new Error("Report data is not available yet.");
        }

        const metrics = data.metrics;

        // Report information
        setText("report-period", data.period || "System Report");
        setText(
            "report-generated",
            data.generatedAt
                ? new Date(data.generatedAt).toLocaleString()
                : "--"
        );

        setText("sample-count", (data.sampleCount !== undefined ? data.sampleCount : "--"));

        // CPU
        setText("cpu-average", `${formatNumber(metrics.cpuAverage)}%`);
        setText("cpu-maximum", `${formatNumber(metrics.cpuMaximum)}%`);

        // RAM and Disk
        setText("ram-average", `${formatNumber(metrics.ramAverage)}%`);
        setText("ram-maximum", `${formatNumber(metrics.ramMaximum)}%`);
        setText("disk-average", `${formatNumber(metrics.diskAverage)}%`);

        // Network
        setText("network-received", formatBytes(metrics.networkReceivedBytes));
        setText("network-sent", formatBytes(metrics.networkSentBytes));

        // Load Average
        setText("load-1", formatNumber(metrics.load1Average));
        setText("load-5", formatNumber(metrics.load5Average));
        setText("load-15", formatNumber(metrics.load15Average));

        // Zombie Processes
        setText("zombie-maximum", (metrics.zombieMaximum !== undefined ? metrics.zombieMaximum : "--"));
        setText("zombie-readings", (metrics.readingsWithZombies !== undefined ? metrics.readingsWithZombies : "--"));

        // Actual report coverage
        updateCoverage(data);

        if (connectionStatus) {
            connectionStatus.textContent = "Live Report";
        }

    } catch (error) {
        console.error("Reports error:", error);

        if (connectionStatus) {
            connectionStatus.textContent = "Offline";
        }

        if (errorMessage) {
            errorMessage.textContent =
                `Could not load the system report: ${error.message}`;
            errorMessage.classList.add("visible");
        }

    } finally {
        if (refreshButton) {
            refreshButton.disabled = false;
            refreshButton.textContent = "Refresh Report";
        }
    }
}

// Refresh button
if (refreshButton) {
    refreshButton.addEventListener("click", loadReport);
}

// Initial report
loadReport();
loadWeekdayMemory();

// Automatically refresh every 60 seconds
setInterval(loadReport, 60000);

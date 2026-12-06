// ==========================================
// SysPet - Fatosa Brain Center
// Prediction API Connection
// ==========================================

const PREDICTION_API = "/api/prediction";

const elements = {
    connection: document.getElementById("brain-connection"),
    prediction: document.getElementById("prediction-value"),
    reason: document.getElementById("prediction-reason"),

    cpuAverage: document.getElementById("cpu-average"),
    ramAverage: document.getElementById("ram-average"),
    diskAverage: document.getElementById("disk-average"),

    cpuBar: document.getElementById("cpu-average-bar"),
    ramBar: document.getElementById("ram-average-bar"),
    diskBar: document.getElementById("disk-average-bar"),

    cpuTrend: document.getElementById("cpu-trend"),
    ramTrend: document.getElementById("ram-trend"),

    window: document.getElementById("prediction-window"),
    time: document.getElementById("prediction-time"),

    error: document.getElementById("brain-error"),
    refresh: document.getElementById("refresh-brain")
};

function formatPercentage(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "--%";
    }

    return number.toFixed(2) + "%";
}

function formatTrend(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "--";
    }

    const sign = number > 0 ? "+" : "";
    return sign + number.toFixed(2) + " percentage points";
}

function updateProgressBar(element, value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        element.style.width = "0%";
        return;
    }

    const safeValue = Math.max(0, Math.min(100, number));
    element.style.width = safeValue + "%";
}

function updatePrediction(data) {
    elements.prediction.textContent = data.prediction || "Unknown";
    elements.reason.textContent = data.reason || "No prediction reason available.";

    elements.cpuAverage.textContent = formatPercentage(data.cpu_average);
    elements.ramAverage.textContent = formatPercentage(data.ram_average);
    elements.diskAverage.textContent = formatPercentage(data.disk_average);

    updateProgressBar(elements.cpuBar, data.cpu_average);
    updateProgressBar(elements.ramBar, data.ram_average);
    updateProgressBar(elements.diskBar, data.disk_average);

    elements.cpuTrend.textContent = formatTrend(data.cpu_trend);
    elements.ramTrend.textContent = formatTrend(data.ram_trend);

    const minutes = Number(data.prediction_horizon_minutes);

    elements.window.textContent =
        Number.isFinite(minutes) && minutes > 0
            ? "Next " + minutes + " minutes"
            : "Not available";

    elements.time.textContent = data.timestamp || "Not available";

    elements.connection.textContent = "Brain Connected";
    elements.connection.style.color = "#55dda0";

    elements.error.textContent = "";
}

async function loadPrediction() {
    try {
        const response = await fetch(PREDICTION_API, {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Prediction API returned status " + response.status);
        }

        const data = await response.json();

        if (data.error) {
            throw new Error(data.error);
        }

        updatePrediction(data);

    } catch (error) {
        elements.connection.textContent = "Connection Error";
        elements.connection.style.color = "#ff8585";

        elements.error.textContent =
            "Unable to load Fatosa's prediction: " + error.message;
    }
}

elements.refresh.addEventListener("click", loadPrediction);

loadPrediction();

setInterval(loadPrediction, 5000);

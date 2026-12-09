// ==========================================
// SysPet - Reports extras
// reports.js owns the numbers, the coverage line and the refresh button.
// This file only adds what the new design needs and the page does not do:
//   1. draws the last hour chart on the canvas in the design's colours
//   2. keeps the two time labels under the chart in step with the data
//   3. keeps the refresh glyph on the button after her script rewrites it
//   4. fills the footer load and swap from /api/metrics
// Remove the script tag and the page still works, just plainer.
// Everything here sits inside its own scope: reports.js already uses some
// of these names at the top level, and two classic scripts share one scope.
// ==========================================

(function () {


const CHART_CPU = "#E97448";
const CHART_RAM = "#7FB3F2";
const CHART_GRID = "#2A2822";

function chartSeries(data) {
    if (!data || !Array.isArray(data.series)) {
        return [];
    }

    return data.series.filter(function (point) {
        return point && Number.isFinite(Number(point.cpu)) && Number.isFinite(Number(point.ram));
    });
}

function timeLabel(stamp) {
    const text = String(stamp || "");

    return text.length >= 16 ? text.slice(11, 16) : "--:--";
}

function drawLine(ctx, series, key, colour, width, top, bottom) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();

    series.forEach(function (point, index) {
        const x = width * index / (series.length - 1);
        const value = Math.max(0, Math.min(100, Number(point[key])));
        const y = bottom - (bottom - top) * value / 100;

        if (index === 0) {
            ctx.moveTo(x, y);
        } else {
            ctx.lineTo(x, y);
        }
    });

    ctx.stroke();
}

async function drawChart() {
    const canvas = document.getElementById("cpuChart");

    if (!canvas) {
        return;
    }

    let series = [];

    try {
        const response = await fetch("/api/report", { cache: "no-store" });

        if (response.ok) {
            series = chartSeries(await response.json());
        }
    } catch (error) {
        console.error("Chart data:", error.message);
    }

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const ratio = window.devicePixelRatio || 1;

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);

    const ctx = canvas.getContext("2d");

    if (!ctx) {
        return;
    }

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const top = 4;
    const bottom = height - 4;

    ctx.strokeStyle = CHART_GRID;
    ctx.lineWidth = 1;

    for (let step = 0; step < 5; step += 1) {
        const y = Math.round(top + (bottom - top) * step / 4) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
    }

    const startLabel = document.getElementById("chart-start");
    const endLabel = document.getElementById("chart-end");

    if (series.length < 2) {
        ctx.fillStyle = "#8B8579";
        ctx.font = "11px 'JetBrains Mono', monospace";
        ctx.textBaseline = "middle";
        ctx.fillText("Not enough data yet", 2, height / 2);

        if (startLabel) startLabel.textContent = "--:--";
        if (endLabel) endLabel.textContent = "--:--";

        return;
    }

    drawLine(ctx, series, "cpu", CHART_CPU, width, top, bottom);
    drawLine(ctx, series, "ram", CHART_RAM, width, top, bottom);

    if (startLabel) startLabel.textContent = timeLabel(series[0].t);
    if (endLabel) endLabel.textContent = timeLabel(series[series.length - 1].t);
}

// Her script replaces the button text with "Refresh Report" after every load,
// which drops the glyph the design puts in front of it.
function keepRefreshGlyph() {
    const button = document.getElementById("refresh-report");

    if (button && !button.disabled && button.textContent.trim() === "Refresh Report") {
        button.textContent = "\u21bb Refresh Report";
    }
}

async function refreshFooter() {
    const line = document.getElementById("load-line");

    if (!line) {
        return;
    }

    try {
        const response = await fetch("/api/metrics", { cache: "no-store" });

        if (!response.ok) {
            throw new Error("status " + response.status);
        }

        const metrics = await response.json();
        const parts = [];
        const load = [metrics.Load_1min, metrics.Load_5min, metrics.Load_15min];

        if (load.some(function (value) { return Number.isFinite(Number(value)); })) {
            parts.push("load " + load.map(function (value) {
                return Number(value).toFixed(2);
            }).join(" "));
        }

        if (Number.isFinite(Number(metrics.Swap_Used_Percent))) {
            parts.push("swap " + Number(metrics.Swap_Used_Percent).toFixed(1) + "%");
        }

        if (parts.length) {
            line.textContent = parts.join(" \u00b7 ");
        }
    } catch (error) {
        console.error("Footer line:", error.message);
    }
}

async function fillMemory() {
    const day = document.getElementById("memory-worst-day");
    const average = document.getElementById("memory-worst-average");
    const readings = document.getElementById("memory-readings");
    const history = document.getElementById("memory-history");

    if (!day || !average || !readings || !history) {
        return;
    }

    try {
        const response = await fetch("/api/memory", { cache: "no-store" });

        if (!response.ok) {
            throw new Error("status " + response.status);
        }

        const memory = await response.json();

        if (memory.status !== "available" || !memory.worstDay) {
            throw new Error("no memory yet");
        }

        const days = Number(memory.daysOfHistory);

        day.textContent = memory.worstDay;
        average.textContent = Number(memory.worstAverageCpu).toFixed(2) + "%";
        readings.textContent = Number(memory.readings).toLocaleString() + " readings";

        if (memory.runnerUpDay) {
            history.textContent =
                days + (days === 1 ? " day" : " days") + " of history. Next worst: " +
                memory.runnerUpDay + " at " + Number(memory.runnerUpAverageCpu).toFixed(2) + "%.";
        } else {
            history.textContent =
                days + (days === 1 ? " day" : " days") + " of history so far. One weekday is all she knows yet.";
        }
    } catch (error) {
        day.textContent = "Not enough history";
        average.textContent = "--";
        readings.textContent = "--";
        history.textContent = "Fatosa needs a few days of readings before she can remember a worst day.";
    }
}

const refreshButton = document.getElementById("refresh-report");

if (refreshButton) {
    refreshButton.addEventListener("click", function () {
        window.setTimeout(drawChart, 900);
        window.setTimeout(fillMemory, 900);
    });
}

setInterval(keepRefreshGlyph, 500);
setInterval(drawChart, 60000);

window.addEventListener("resize", function () {
    window.setTimeout(drawChart, 200);
});

keepRefreshGlyph();
drawChart();
fillMemory();
refreshFooter();
setInterval(refreshFooter, 15000);
setInterval(fillMemory, 60000);

})();

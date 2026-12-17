// SysPet dashboard - live panels.
// Draws the 60 minute trend, the collector.csv tail and the 12 hour mood
// strip from the real APIs. app.js is not touched: this file only reads the
// mood that app.js already put on screen.

const LIVE_REFRESH_MS = 15000;
const MOOD_SYNC_MS = 60000;

const MOOD_COLORS = {
    happy: "#57C08A",
    tired: "#E5B45E",
    hungry: "#E97448",
    feverish: "#E2705A",
    scared: "#9C7BD6",
    worried: "#7FB3F2",
    sleeping: "#4C5A72"
};

// ---------- 60 minute trend ----------
const CHART_WIDTH = 600;
const CHART_HEIGHT = 120;

function chartY(value) {
    const number = Number(value);
    const safe = Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 0;
    return (CHART_HEIGHT - 6) - (safe / 100) * (CHART_HEIGHT - 12);
}

function seriesPoints(series, key) {
    if (!Array.isArray(series) || series.length < 2) {
        return "";
    }

    return series.map(function (row, index) {
        const x = (index * CHART_WIDTH) / (series.length - 1);
        return x.toFixed(1) + "," + chartY(row[key]).toFixed(1);
    }).join(" ");
}

async function refreshTrend() {
    const cpuLine = document.getElementById("trend-cpu");
    const ramLine = document.getElementById("trend-ram");
    const note = document.getElementById("trend-note");

    if (!cpuLine || !ramLine) {
        return;
    }

    try {
        const response = await fetch("/api/report", { cache: "no-store" });

        if (!response.ok) {
            throw new Error("status " + response.status);
        }

        const report = await response.json();
        const series = Array.isArray(report.series) ? report.series : [];

        cpuLine.setAttribute("points", seriesPoints(series, "cpu"));
        ramLine.setAttribute("points", seriesPoints(series, "ram"));

        if (note) {
            note.textContent = series.length
                ? series.length + " samples - 0-100% scale"
                : "waiting for the collector";
        }
    } catch (error) {
        if (note) {
            note.textContent = "report unavailable";
        }
        console.error("Trend panel:", error.message);
    }
}

// ---------- collector.csv tail ----------
function makeCell(text) {
    const cell = document.createElement("td");
    cell.textContent = text;
    return cell;
}

async function refreshTail() {
    const body = document.getElementById("tail-rows");
    const note = document.getElementById("tail-note");

    if (!body) {
        return;
    }

    try {
        const response = await fetch("/api/collector-tail", { cache: "no-store" });

        if (!response.ok) {
            throw new Error("status " + response.status);
        }

        const data = await response.json();
        const rows = Array.isArray(data.rows) ? data.rows : [];

        body.replaceChildren();

        rows.forEach(function (row) {
            const line = document.createElement("tr");
            const stamp = String(row.Timestamp || "");

            line.append(
                makeCell(stamp.slice(11) || stamp),
                makeCell(String(row.CPU || "")),
                makeCell(String(row.RAM || "")),
                makeCell(String(row.Disk || ""))
            );

            body.append(line);
        });

        if (note) {
            note.textContent = rows.length
                ? data.total_rows + " rows in collector.csv"
                : "collector.csv is empty";
        }
    } catch (error) {
        if (note) {
            note.textContent = "tail unavailable";
        }
        console.error("Tail panel:", error.message);
    }
}

// ---------- 12 hour mood history ----------
function hourLabel(stamp) {
    const date = new Date(stamp);
    const hour = date.getHours();
    const shown = hour % 12 === 0 ? 12 : hour % 12;
    return shown + (hour < 12 ? "a" : "p");
}

async function refreshMoodStrip() {
    const strip = document.getElementById("mood-strip");
    const note = document.getElementById("mood-note");

    if (!strip) {
        return;
    }

    try {
        const response = await fetch("/api/mood-history", { cache: "no-store" });

        if (!response.ok) {
            throw new Error("status " + response.status);
        }

        const data = await response.json();
        const entries = Array.isArray(data.entries) ? data.entries : [];
        const hour = 60 * 60 * 1000;
        const now = Date.now();

        strip.replaceChildren();

        for (let step = 11; step >= 0; step -= 1) {
            const bucketEnd = now - step * hour;
            const bucketStart = bucketEnd - hour;
            let mood = "";

            entries.forEach(function (entry) {
                const stamp = Date.parse(entry.t);

                if (Number.isFinite(stamp) && stamp <= bucketEnd && stamp >= bucketStart - hour) {
                    mood = String(entry.mood || "");
                }
            });

            const cell = document.createElement("div");
            cell.className = "mood-cell";

            const chip = document.createElement("i");
            chip.style.background = MOOD_COLORS[mood.toLowerCase()] || "#2A2822";

            const label = document.createElement("span");
            label.textContent = hourLabel(bucketEnd);

            cell.append(chip, label);
            strip.append(cell);
        }

        if (note) {
            const temporary = data.storage === "tmp" ? " (temporary - cleared on restart)" : "";

            note.textContent = entries.length
                ? entries.length + " moods recorded" + temporary
                : "recording starts now - the strip fills as Fatosa changes mood" + temporary;
        }
    } catch (error) {
        if (note) {
            note.textContent = "mood history unavailable";
        }
        console.error("Mood strip:", error.message);
    }
}

async function reportMood() {
    const nameElement = document.getElementById("mood-name");

    if (!nameElement) {
        return;
    }

    // Manual Test Mode writes its mood into this same element, so posting it
    // here would record a demonstration as if it were real history.
    if (typeof manualMoodOverride !== "undefined" && manualMoodOverride) {
        return;
    }

    const mood = nameElement.textContent.trim();

    if (!mood) {
        return;
    }

    try {
        const response = await fetch("/api/mood-history", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mood: mood })
        });

        if (response.ok) {
            // draw the cell we just recorded instead of waiting for the next poll
            refreshMoodStrip();
        }
    } catch (error) {
        console.error("Mood report:", error.message);
    }
}

refreshTrend();
refreshTail();
refreshMoodStrip();
reportMood();

setInterval(function () {
    refreshTrend();
    refreshTail();
}, LIVE_REFRESH_MS);

setInterval(function () {
    reportMood();
    refreshMoodStrip();
}, LIVE_REFRESH_MS);

// ==========================================
// SysPet - Security Center extras
// security-center.js owns the report, the four checks and the scan button.
// This file only adds what the new design needs and the page does not do:
//   1. colours the report lines the way the design shows them
//   2. gives the connection pill its dot state from the text her script writes
//   3. fills the footer load and swap from /api/metrics
// Remove the script tag and the page still works, just plainer.
// ==========================================

const REPORT_CLASSES = [
    { test: /^=+$/, name: "rep-box" },
    { test: /Guard Dog$|Security Checks Completed$/, name: "rep-title" },
    { test: /^Security Check \d+:|^Top \d+ processes by CPU usage:$/, name: "rep-head" },
    { test: /^-+$/, name: "rep-rule" },
    { test: /^Warning:/i, name: "rep-warn" },
    { test: /^Status:\s*SAFE/i, name: "rep-ok" },
    { test: /^Status:\s*WARNING/i, name: "rep-warn" }
];

function lineClass(line) {
    const trimmed = line.trim();

    if (!trimmed) {
        return "";
    }

    for (let index = 0; index < REPORT_CLASSES.length; index += 1) {
        if (REPORT_CLASSES[index].test.test(trimmed)) {
            return REPORT_CLASSES[index].name;
        }
    }

    return "";
}

function colourReport() {
    const report = document.getElementById("security-report");

    if (!report) {
        return;
    }

    const text = report.textContent;

    // already coloured, or nothing new to do
    if (report.dataset.raw === text) {
        return;
    }

    report.dataset.raw = text;

    const lines = text.split("\n");
    const fragment = document.createDocumentFragment();

    lines.forEach(function (line, index) {
        const span = document.createElement("span");
        const name = lineClass(line);

        if (name) {
            span.className = name;
        }

        span.textContent = line;
        fragment.append(span);

        if (index < lines.length - 1) {
            fragment.append("\n");
        }
    });

    report.replaceChildren(fragment);
}

function markConnection() {
    const pill = document.getElementById("security-connection");

    if (!pill) {
        return;
    }

    const text = pill.textContent.trim().toLowerCase();
    let state = "is-warn";

    if (text === "connected") {
        state = "is-ok";
    } else if (text.indexOf("disconnect") === 0 || text.indexOf("failed") !== -1) {
        state = "is-bad";
    }

    pill.classList.remove("is-ok", "is-warn", "is-bad");
    pill.classList.add(state);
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

setInterval(function () {
    colourReport();
    markConnection();
}, 400);

colourReport();
markConnection();
refreshFooter();
setInterval(refreshFooter, 15000);

// ==========================================
// SysPet - Monitoring page extras
// monitoring.js owns the numbers. This file only does two things the page
// needs for the new design, and it never touches monitoring.js:
//   1. splits the "%" off the big value so it can sit small and dim
//   2. fills the footer line with the load average and swap from /api/metrics
// Remove the script tag and the page still works, just plainer.
// ==========================================

const PERCENT_IDS = ["cpu-value", "ram-value", "disk-value"];

function splitPercent(element) {
    const text = element.textContent.trim();

    // monitoring.js writes "78.20%", so there is nothing to do until it has
    if (!text.endsWith("%") || element.dataset.split === text) {
        return;
    }

    const number = document.createElement("b");
    number.textContent = text.slice(0, -1);

    const unit = document.createElement("i");
    unit.textContent = "%";

    element.replaceChildren(number, unit);
    element.dataset.split = text;
}

function refreshValues() {
    PERCENT_IDS.forEach(function (id) {
        const element = document.getElementById(id);

        if (element) {
            splitPercent(element);
        }
    });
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

refreshValues();
setInterval(refreshValues, 500);

refreshFooter();
setInterval(refreshFooter, 5000);

// ==========================================
// SysPet - Brain Center extras
// brain-center.js owns the prediction, the averages, the trends, the
// horizon, the time and the refresh button. This file only adds what the
// new design needs and the page does not do:
//   1. sets the "%" and the "percentage points" a step smaller than the
//      number, the way the design shows them
//   2. fills the footer load and swap from /api/metrics
// Remove the script tag and the page still works, just plainer.
// ==========================================

const UNIT_SPLITS = [
    { id: "cpu-average", unit: "%" },
    { id: "ram-average", unit: "%" },
    { id: "disk-average", unit: "%" },
    { id: "cpu-trend", unit: " percentage points" },
    { id: "ram-trend", unit: " percentage points" }
];

// Her script writes the whole value as one text node on every poll, so the
// smaller unit has to be put back each time the text changes.
function splitUnit(id, unit) {
    const element = document.getElementById(id);

    if (!element) {
        return;
    }

    const text = element.textContent || "";

    if (!text.endsWith(unit) || text.length === unit.length) {
        return;
    }

    if (element.dataset.raw === text && element.firstElementChild) {
        return;
    }

    element.dataset.raw = text;
    element.textContent = text.slice(0, text.length - unit.length);

    const small = document.createElement("i");
    small.textContent = unit;
    element.appendChild(small);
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
    UNIT_SPLITS.forEach(function (entry) {
        splitUnit(entry.id, entry.unit);
    });
}, 400);

UNIT_SPLITS.forEach(function (entry) {
    splitUnit(entry.id, entry.unit);
});

refreshFooter();
setInterval(refreshFooter, 15000);

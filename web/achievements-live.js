// ==========================================
// SysPet - Achievements extras
// achievements.js owns the counts, the percentage, the progress bar width and
// the journey sentence. This file only adds what the new design needs and the
// page does not do:
//   1. shows the same percentage in large type at the end of the progress bar
//      (her script writes it once, into the overview card)
//   2. fills the footer load and swap from /api/metrics
// Everything here sits inside its own scope, so no name can collide with hers.
// Remove the script tag and the page still works, just plainer.
// ==========================================

(function () {

function mirrorPercentage() {
    const source = document.getElementById("progress-percent");
    const target = document.getElementById("progress-percent-big");

    if (source && target && target.textContent !== source.textContent) {
        target.textContent = source.textContent;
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

setInterval(mirrorPercentage, 300);
mirrorPercentage();
refreshFooter();
setInterval(refreshFooter, 15000);

})();

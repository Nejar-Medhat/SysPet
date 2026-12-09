// ==========================================
// SysPet - Mood Lab extras
// mood-lab.js owns the cards and the preview. This file only fills in two
// pieces of real data the page does not fetch for itself:
//   1. the ASCII face beside each Fatosa, read from /api/faces (the same
//      faces/ascii-faces.txt her team drew)
//   2. the load average and swap in the footer, from /api/metrics
// Remove the script tag and the page still works, just without those.
// ==========================================

function cleanFace(text) {
    return String(text)
        .split("\n")
        .filter(function (line) {
            return line.trim() !== "" && !/^=+$/.test(line.trim());
        })
        .join("\n");
}

async function loadFaces() {
    try {
        const response = await fetch("/api/faces", { cache: "no-store" });

        if (!response.ok) {
            throw new Error("status " + response.status);
        }

        const faces = await response.json();

        document.querySelectorAll(".mood-ascii").forEach(function (slot) {
            const face = faces[String(slot.dataset.mood || "").toUpperCase()];

            if (face) {
                slot.textContent = cleanFace(face);
            }
        });
    } catch (error) {
        console.error("ASCII faces:", error.message);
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

loadFaces();
refreshFooter();
setInterval(refreshFooter, 15000);

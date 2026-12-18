const moodInformation = {
    happy: {
        name: "Happy",
        description: "Your system is healthy and running smoothly."
    },
    tired: {
        name: "Tired",
        description: "CPU or RAM usage is high. Your system needs some relief."
    },
    hungry: {
        name: "Hungry",
        description: "Free disk space is getting low. Your system needs storage."
    },
    feverish: {
        name: "Feverish",
        description: "Zombie processes are piling up. Check for stuck child processes."
    },
    scared: {
        name: "Scared",
        description: "A security event was detected and needs attention."
    },
    worried: {
        name: "Worried",
        description: "The Brain predicts a possible system problem."
    },
    sleeping: {
        name: "Sleeping",
        description: "The system has been inactive for a while."
    }
};

async function loadMoodCharacters() {
    try {
        const response = await fetch("/fatosa.svg", {
            cache: "no-cache"
        });

        if (!response.ok) {
            throw new Error("Could not load Fatosa SVG.");
        }

        const svgText = await response.text();
        const parser = new DOMParser();
        const svgDocument = parser.parseFromString(
            svgText,
            "image/svg+xml"
        );

        const originalSvg = svgDocument.documentElement;

        if (
            originalSvg.tagName.toLowerCase() !== "svg" ||
            svgDocument.querySelector("parsererror")
        ) {
            throw new Error("Fatosa SVG is invalid.");
        }

        document.querySelectorAll(".mood-character").forEach(container => {
            const mood = container.dataset.expression;

            if (!moodInformation[mood]) {
                return;
            }

            const character = document.importNode(originalSvg, true);

            character.id = `fatosa-${mood}-character`;
            character.classList.add(
                "fatosa-svg",
                "fatosa-character",
                `mood-${mood}`
            );

            character.setAttribute("role", "img");
            character.setAttribute(
                "aria-label",
                `Fatosa ${mood} expression`
            );

            container.replaceChildren(character);
        });

        console.log("All seven Fatosa expressions loaded.");

    } catch (error) {
        console.error("Mood Lab character loading failed:", error);

        document.querySelectorAll(".mood-character").forEach(container => {
            container.textContent = "Fatosa could not be loaded.";
        });
    }
}

function setupMoodPreview() {
    const buttons = document.querySelectorAll(".mood-preview-btn");
    const cards = document.querySelectorAll(".mood-card");
    const name = document.getElementById("selected-mood-name");
    const description = document.getElementById("selected-mood-description");
    const note = document.getElementById("moodlab-note");

    buttons.forEach(button => {
        button.addEventListener("click", () => {
            const mood = button.dataset.mood;
            const information = moodInformation[mood];

            if (!information) return;

            cards.forEach(card => {
                card.classList.toggle(
                    "selected",
                    card.dataset.mood === mood
                );
            });

            name.textContent = information.name;
            description.textContent = information.description;
            note.textContent =
                `${information.name} mood selected. You are previewing Fatosa's ${information.name.toLowerCase()} expression.`;
        });
    });
}

document.addEventListener("DOMContentLoaded", () => {
    loadMoodCharacters();
    setupMoodPreview();
});

// The preview starts on the mood the system is really in, and keeps following it
// until a mood is picked by hand. "Automatic" goes back to following the system.
// The rule itself lives in mood-rule.js, shared with the Dashboard.
(function () {
    let manual = false;
    let recentCpuReadings = [];
    let cachedLimits = null;
    let securityCheckedAt = 0;
    let securityEventActive = false;

    function showMood(mood, note) {
        const information = moodInformation[mood];

        if (!information) {
            return;
        }

        document.querySelectorAll(".mood-card").forEach(function (card) {
            card.classList.toggle("selected", card.dataset.mood === mood);
        });

        const name = document.getElementById("selected-mood-name");
        const description = document.getElementById("selected-mood-description");
        const noteElement = document.getElementById("moodlab-note");

        if (name) {
            name.textContent = information.name;
        }

        if (description) {
            description.textContent = information.description;
        }

        if (noteElement && note) {
            noteElement.textContent = note;
        }
    }

    async function loadLimits() {
        if (cachedLimits) {
            return cachedLimits;
        }

        try {
            const response = await fetch("/api/thresholds", { cache: "no-store" });

            if (response.ok) {
                const data = await response.json();

                cachedLimits = {
                    cpu: Number(data.CPU_THRESHOLD),
                    load: Number(data.LOAD_THRESHOLD),
                    disk: Number(data.DISK_THRESHOLD),
                    zombies: Number(data.ZOMBIE_THRESHOLD),
                    sleepingCpu: Number(data.SLEEPING_CPU_LIMIT),
                    sleepingReadings: Number(data.SLEEPING_READINGS)
                };
            }
        } catch (error) {
            console.error("Mood Lab could not read the thresholds:", error.message);
        }

        return cachedLimits;
    }

    async function loadSecurityState() {
        if (Date.now() - securityCheckedAt < 30000) {
            return securityEventActive;
        }

        try {
            const response = await fetch("/api/security", { cache: "no-store" });

            if (response.ok) {
                const data = await response.json();
                const report = String(data.report || "");
                const failedLogins =
                    /sshd.*(failed password|authentication failure|invalid user)/i.test(report);
                const integrityWarning =
                    Boolean(data.checks) && data.checks.fileIntegrity === "warning";

                securityEventActive = failedLogins || integrityWarning;
                securityCheckedAt = Date.now();
            }
        } catch (error) {
            console.error("Mood Lab could not read the security state:", error.message);
        }

        return securityEventActive;
    }

    let predictionCheckedAt = 0;
    let cachedPrediction = "";

    async function loadPrediction() {
        if (Date.now() - predictionCheckedAt < 15000) {
            return cachedPrediction;
        }

        try {
            const response = await fetch("/api/prediction", { cache: "no-store" });

            if (response.ok) {
                const data = await response.json();
                cachedPrediction = String((data && data.prediction) || "");
                predictionCheckedAt = Date.now();
            }
        } catch (error) {
            console.error("Mood Lab could not read the prediction:", error.message);
        }

        return cachedPrediction;
    }

    async function followSystem() {
        if (manual || !window.SysPetMoodRule) {
            return;
        }

        try {
            const response = await fetch("/api/metrics", { cache: "no-store" });

            if (!response.ok) {
                return;
            }

            const metrics = await response.json();
            const cpu = Number(metrics.CPU);

            if (Number.isFinite(cpu)) {
                recentCpuReadings.push(cpu);

                if (recentCpuReadings.length > 18) {
                    recentCpuReadings.shift();
                }
            }

            const limits = await loadLimits();
            const scared = await loadSecurityState();
            const mood = window.SysPetMoodRule.decide(metrics, {
                securityEventActive: scared,
                recentCpuReadings: recentCpuReadings,
                limits: limits
            });

            const predicted = await loadPrediction();
            const finalName = window.SysPetMoodRule.withForecast(mood.name, predicted);
            const key = String(finalName || "").toLowerCase();

            if (moodInformation[key]) {
                showMood(key, "Following the system: Fatosa is " + finalName + " right now.");
            }
        } catch (error) {
            console.error("Mood Lab could not read the system mood:", error.message);
        }
    }

    document.addEventListener("DOMContentLoaded", function () {
        document.querySelectorAll(".mood-preview-btn").forEach(function (button) {
            button.addEventListener("click", function () {
                manual = true;
            }, true);
        });

        const link = document.querySelector(".moodlab-dashboard-link");

        if (link && !document.querySelector(".mood-automatic-btn")) {
            const button = document.createElement("button");

            button.type = "button";
            button.className = "mood-automatic-btn";
            button.textContent = "Automatic";
            button.addEventListener("click", function () {
                manual = false;
                followSystem();
            });

            link.insertAdjacentElement("beforebegin", button);
        }

        followSystem();
        setInterval(followSystem, 5000);
    });
})();

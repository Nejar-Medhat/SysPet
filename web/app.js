// ==========================================
// SysPet - Fatosa
// Dashboard Data Connection + Pet Controller
// ==========================================

const API_URL = "/api/metrics";
const PREDICTION_URL = "/api/prediction";
const FATOSA_URL = "/fatosa.svg";
const SAVED_REFRESH_SECONDS =
    Number(localStorage.getItem("syspet-refresh-interval")) || 10;

const REFRESH_INTERVAL = SAVED_REFRESH_SECONDS * 1000;

const elements = {
    cpu: document.getElementById("cpu-value"),
    ram: document.getElementById("ram-value"),
    disk: document.getElementById("disk-value"),
    zombies: document.getElementById("zombie-value"),

    cpuBar: document.getElementById("cpu-bar"),
    ramBar: document.getElementById("ram-bar"),
    diskBar: document.getElementById("disk-bar"),

    moodName: document.getElementById("mood-name"),
    moodDescription: document.getElementById("mood-description"),
    petMessage: document.getElementById("pet-message"),

    predictionTitle: document.getElementById("prediction-title"),
    predictionReason: document.getElementById("prediction-reason"),

    fatosaContainer: document.getElementById("fatosa-container")
};

// ==========================================
// LOAD FATOSA AS INLINE SVG
// ==========================================

let fatosaLoaded = false;

async function loadFatosa() {
    if (!elements.fatosaContainer) {
        console.error("Fatosa container was not found.");
        return;
    }

    try {
        const response = await fetch(FATOSA_URL);

        if (!response.ok) {
            throw new Error("Could not load Fatosa SVG.");
        }

        const svgText = await response.text();

        const parser = new DOMParser();
        const svgDocument = parser.parseFromString(
            svgText,
            "image/svg+xml"
        );

        const svg = svgDocument.documentElement;

        if (
            svg.tagName.toLowerCase() !== "svg" ||
            svg.querySelector("parsererror")
        ) {
            throw new Error("Fatosa SVG is invalid.");
        }

        const importedSVG = document.importNode(svg, true);

        importedSVG.id = "fatosa-character";
        importedSVG.setAttribute("class", "fatosa-svg");

        elements.fatosaContainer.replaceChildren(importedSVG);

        fatosaLoaded = true;

        console.log("Fatosa loaded as interactive SVG!");

    } catch (error) {
        console.error("Could not load Fatosa:", error);
    }
}

// ==========================================
// METRICS
// ==========================================

function updateMetric(element, value, suffix) {
    if (!element) return;

    const number = Number(value);
    if (!Number.isFinite(number)) return;

    element.textContent = number.toFixed(2) + (suffix || "");
}

function updateBar(element, value) {
    if (!element) return;

    const number = Number(value);
    if (!Number.isFinite(number)) return;

    element.style.width =
        Math.max(0, Math.min(100, number)) + "%";
}

// ==========================================
// MOOD DETECTION
// ==========================================

// The added VM metric: zombie processes stand in for CPU temperature,
// because a virtual machine has no readable thermal sensor.
const ZOMBIE_FEVER_LIMIT = 3;

// Sleeping needs the CPU to stay quiet for several readings in a row.
const SLEEPING_CPU_LIMIT = 15;
const SLEEPING_READINGS = 18;

let recentCpuReadings = [];
let securityEventActive = false;

function determineMood(metrics) {
    const cpu = Number(metrics.CPU);
    const ram = Number(metrics.RAM);
    const disk = Number(metrics.Disk);
    const zombies = Number(metrics.Zombie_Count);

    if (securityEventActive) {
        return {
            name: "Scared",
            description: "The Guard Dog reported a security event.",
            message: "Something unusual is happening!"
        };
    }

    if (zombies >= ZOMBIE_FEVER_LIMIT) {
        return {
            name: "Feverish",
            description: "Zombie processes are piling up.",
            message: "I'm feeling feverish!"
        };
    }

    if (
        recentCpuReadings.length >= SLEEPING_READINGS &&
        recentCpuReadings.every(value => value < SLEEPING_CPU_LIMIT)
    ) {
        return {
            name: "Sleeping",
            description: "The CPU has been quiet for several minutes.",
            message: "Zzz... wake me when you need me."
        };
    }

    return {
        name: "Happy",
        description: "Your system is operating normally.",
        message: "Everything looks good!"
    };
}

// ==========================================
// FATOSA MOOD CONTROLLER
// ==========================================

function setFatosaMood(moodName) {
    if (!fatosaLoaded) return;

    const svg = document.getElementById("fatosa-character");

    if (!svg) return;

    const moods = [
        "happy",
        "tired",
        "hungry",
        "feverish",
        "scared",
        "worried",
        "sleeping"
    ];

    moods.forEach(mood => {
        svg.classList.remove("mood-" + mood);
    });

    const selectedMood = String(moodName).toLowerCase();

    if (moods.includes(selectedMood)) {
        svg.classList.add("mood-" + selectedMood);
    }

    console.log("Fatosa mood:", selectedMood);
}

let manualMoodOverride = null;

const moodDetails = {
    Happy: {
        description: "Your system is operating normally.",
        message: "Everything looks good!"
    },
    Tired: {
        description: "Your system is working very hard.",
        message: "I'm getting tired. Let me rest!"
    },
    Hungry: {
        description: "Your system needs more free disk space.",
        message: "I need some free space!"
    },
    Feverish: {
        description: "System temperature needs attention.",
        message: "I'm feeling a little hot!"
    },
    Scared: {
        description: "A security event needs attention.",
        message: "Something unusual happened!"
    },
    Worried: {
        description: "The system may need attention soon.",
        message: "I think something needs checking!"
    },
    Sleeping: {
        description: "Your system has been inactive.",
        message: "I'm taking a little rest!"
    }
};

function updateMood(metrics) {
    const automaticMood = determineMood(metrics);
    const moodName = manualMoodOverride || automaticMood.name;
    const mood = moodDetails[moodName]
        ? { name: moodName, ...moodDetails[moodName] }
        : automaticMood;

    if (elements.moodName) {
        elements.moodName.textContent = mood.name;
    }

    if (elements.moodDescription) {
        elements.moodDescription.textContent = mood.description;
    }

    if (elements.petMessage) {
        elements.petMessage.textContent = mood.message;
    }

    setFatosaMood(mood.name);
}

// ==========================================
// MANUAL MOOD TESTING
// ==========================================

document.querySelectorAll(".mood-test-btn[data-mood]").forEach(button => {
    button.addEventListener("click", () => {
        const selectedMood = button.dataset.mood;
        manualMoodOverride = selectedMood;

        const mood = moodDetails[selectedMood];

        if (!mood) return;

        if (elements.moodName) {
            elements.moodName.textContent = selectedMood;
        }

        if (elements.moodDescription) {
            elements.moodDescription.textContent = mood.description;
        }

        if (elements.petMessage) {
            elements.petMessage.textContent = mood.message;
        }

        setFatosaMood(selectedMood);
        console.log("Manual mood test:", selectedMood);
    });
});

const automaticMoodButton = document.getElementById("automatic-mood-btn");

if (automaticMoodButton) {
    automaticMoodButton.addEventListener("click", () => {
        manualMoodOverride = null;
        refreshDashboard();
        console.log("Automatic mood mode restored.");
    });
}


// ==========================================
// ALERT MANAGER
// ==========================================

const ALERTS_API = "/api/security";
const PERSISTENT_ALERTS_API = "/api/alerts";
const MAX_ALERTS = 5;

const alertHistory = [];
const activeAlertKeys = new Set();
let currentPredictionStatus = "Stable";

function isNotificationEnabled(settingId) {
    return localStorage.getItem("syspet-" + settingId) !== "false";
}

function clearAlertKeys(prefix) {
    Array.from(activeAlertKeys).forEach(key => {
        if (key.indexOf(prefix) === 0) {
            activeAlertKeys.delete(key);
        }
    });
}

function addAlert(type, title, message, key) {
    if (activeAlertKeys.has(key)) return;

    activeAlertKeys.add(key);

    const alert = {
        type,
        title,
        message,
        time: new Date(),
        key
    };

    alertHistory.unshift(alert);

    if (alertHistory.length > MAX_ALERTS) {
        alertHistory.pop();
    }

    renderAlerts();

    fetch(PERSISTENT_ALERTS_API, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            type: alert.type,
            title: alert.title,
            message: alert.message,
            key: alert.key
        })
    }).then(response => {
        if (!response.ok) {
            console.error("Could not save alert:", response.status);
        }
    }).catch(error => {
        console.error("Alert logging failed:", error);
    });
}

async function loadAlertHistory() {
    try {
        const response = await fetch(PERSISTENT_ALERTS_API, {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Alerts API returned " + response.status);
        }

        const data = await response.json();

        if (!data.success || !Array.isArray(data.alerts)) {
            throw new Error("Invalid alerts response.");
        }

        alertHistory.length = 0;
        activeAlertKeys.clear();

        data.alerts.forEach(savedAlert => {
            const key = String(savedAlert.key || "");

            if (!["system", "prediction", "security"].includes(savedAlert.type)) {
                return;
            }

            alertHistory.push({
                type: savedAlert.type,
                title: String(savedAlert.title || ""),
                message: String(savedAlert.message || ""),
                time: new Date(savedAlert.timestamp),
                key: key
            });

            if (key) activeAlertKeys.add(key);
        });

        renderAlerts();

        console.log("Persistent alert history loaded:", alertHistory.length);
    } catch (error) {
        console.error("Could not restore alert history:", error);
    }
}

function renderAlerts() {
    const list = document.getElementById("alerts-list");
    const count = document.getElementById("alert-count");

    if (!list || !count) return;

    count.textContent =
        alertHistory.length + (alertHistory.length === 1 ? " Alert" : " Alerts");

    list.replaceChildren();

    if (alertHistory.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-alert";

        const icon = document.createElement("span");
        icon.textContent = "✓";

        const message = document.createElement("p");
        message.textContent = "No alerts to display yet.";

        empty.append(icon, message);
        list.appendChild(empty);
        return;
    }

    alertHistory.forEach(alert => {
        const item = document.createElement("div");
        item.className = "alert-item alert-" + alert.type;

        const heading = document.createElement("strong");
        heading.textContent = alert.title;

        const message = document.createElement("p");
        message.textContent = alert.message;

        const time = document.createElement("small");
        time.textContent = alert.time.toLocaleTimeString();

        item.append(heading, message, time);
        list.appendChild(item);
    });
}

function checkSystemAlerts(metrics) {
    if (!isNotificationEnabled("system-alerts")) return;

    const checks = [
        {
            key: "cpu",
            value: Number(metrics.CPU),
            threshold: 70,
            title: "High CPU Usage",
            message: value => "CPU usage reached " + value.toFixed(1) + "%."
        },
        {
            key: "ram",
            value: Number(metrics.RAM),
            threshold: 85,
            title: "High RAM Usage",
            message: value => "RAM usage reached " + value.toFixed(1) + "%."
        },
        {
            key: "disk",
            value: Number(metrics.Disk),
            threshold: 85,
            title: "Low Disk Space",
            message: value => "Disk usage reached " + value.toFixed(1) + "%."
        },
        {
            key: "zombies",
            value: Number(metrics.Zombie_Count),
            threshold: 2,
            title: "Zombie Processes Detected",
            message: value => value + " zombie process(es) detected."
        }
    ];

    checks.forEach(check => {
        const triggered =
            Number.isFinite(check.value) &&
            (check.key === "zombies"
                ? check.value > check.threshold
                : check.value >= check.threshold);

        if (triggered) {
            addAlert(
                "system",
                check.title,
                check.message(check.value),
                "system-" + check.key
            );
        } else {
            activeAlertKeys.delete("system-" + check.key);
        }
    });
}

function checkPredictionAlerts(prediction) {
    if (!isNotificationEnabled("prediction-alerts")) return;

    const status = String(prediction.prediction || "Stable");
    const savedStatus = localStorage.getItem("syspet-last-brain-status");

    if (status.toLowerCase() === "stable") {
        clearAlertKeys("prediction-");
        currentPredictionStatus = "Stable";
        localStorage.setItem("syspet-last-brain-status", "Stable");
        return;
    }

    if (status === savedStatus) {
        currentPredictionStatus = status;
        return;
    }

    clearAlertKeys("prediction-");
    currentPredictionStatus = status;

    localStorage.setItem("syspet-last-brain-status", status);

    addAlert(
        "prediction",
        "Brain Prediction: " + status,
        prediction.reason || "Brain detected a possible future system issue.",
        "prediction-" + status
    );
}

async function checkSecurityAlerts() {
    if (!isNotificationEnabled("security-alerts")) return;

    try {
        const response = await fetch(ALERTS_API, { cache: "no-store" });
        if (!response.ok) return;

        const data = await response.json();
        const report = String(data.report || "");

        const failedParts = report.split(
            "Security Check 2: Failed Login Attempts"
        );

        const failedSection = failedParts.length > 1
            ? failedParts[1].split("Security Check 3:")[0]
            : "";

        const failedRecords = failedSection
            .split("\n")
            .filter(line =>
                /failed password|authentication failure|invalid user/i.test(line)
            );

        if (failedRecords.length > 0) {
            const eventKey =
                "security-failed-logins-" + failedRecords.join("|");

            addAlert(
                "security",
                "Failed Login Attempts",
                failedRecords.length + " failed login record(s) found in the security report.",
                eventKey
            );
        } else {
            clearAlertKeys("security-failed-logins-");
        }

        if (data.checks && data.checks.fileIntegrity === "warning") {
            addAlert(
                "security",
                "File Integrity Warning",
                "DESIGN.md has changed from its saved SHA-256 baseline.",
                "security-file-integrity"
            );
        } else {
            activeAlertKeys.delete("security-file-integrity");
        }

    } catch (error) {
        console.error("Could not check security alerts:", error);
    }
}

// ==========================================
// END ALERT MANAGER

// ==========================================

// LOAD SYSTEM METRICS
// ==========================================

async function loadMetrics() {
    try {
        const response = await fetch(API_URL);

        if (!response.ok) {
            throw new Error(
                "API returned status " + response.status
            );
        }

        const metrics = await response.json();

        updateMetric(elements.cpu, metrics.CPU, "%");
        updateMetric(elements.ram, metrics.RAM, "%");
        updateMetric(elements.disk, metrics.Disk, "%");
        updateMetric(elements.zombies, metrics.Zombie_Count, "");

        updateBar(elements.cpuBar, metrics.CPU);
        updateBar(elements.ramBar, metrics.RAM);
        updateBar(elements.diskBar, metrics.Disk);

        const cpuReading = Number(metrics.CPU);
        if (Number.isFinite(cpuReading)) {
            recentCpuReadings.push(cpuReading);
            if (recentCpuReadings.length > SLEEPING_READINGS) {
                recentCpuReadings.shift();
            }
        }

        updateMood(metrics);
        checkSystemAlerts(metrics);

        console.log("SysPet metrics updated:", metrics);

    } catch (error) {
        console.error(
            "Could not load system metrics:",
            error
        );
    }
}

// ==========================================
// LOAD BRAIN PREDICTION
// ==========================================

async function loadPrediction() {
    try {
        const response = await fetch(PREDICTION_URL);

        if (!response.ok) {
            throw new Error(
                "Prediction API returned status " +
                response.status
            );
        }

        const prediction = await response.json();

        // Apply Brain prediction to Fatosa's automatic mood.
        // Manual Mood Lab override always has priority.
        const predictedMood = prediction.prediction;

        if (
            !manualMoodOverride &&
            ["Hungry", "Tired", "Worried"].includes(predictedMood)
        ) {
            const mood = moodDetails[predictedMood];

            if (mood) {
                if (elements.moodName) {
                    elements.moodName.textContent = predictedMood;
                }

                if (elements.moodDescription) {
                    elements.moodDescription.textContent = mood.description;
                }

                if (elements.petMessage) {
                    elements.petMessage.textContent = mood.message;
                }

                setFatosaMood(predictedMood);
            }
        }

        if (elements.predictionTitle) {
            elements.predictionTitle.textContent =
                prediction.prediction || "Not available";
        }

        if (elements.predictionReason) {
            elements.predictionReason.textContent =
                prediction.reason ||
                "No explanation available.";
        }

        checkPredictionAlerts(prediction);

        console.log(
            "Fatosa prediction updated:",
            prediction
        );

    } catch (error) {
        console.error(
            "Could not load prediction:",
            error
        );

        if (elements.predictionTitle) {
            elements.predictionTitle.textContent =
                "Unavailable";
        }

        if (elements.predictionReason) {
            elements.predictionReason.textContent =
                "Waiting for Brain prediction...";
        }
    }
}

// ==========================================
// DASHBOARD REFRESH
// ==========================================

async function refreshSecurityState() {
    try {
        const response = await fetch(ALERTS_API, { cache: "no-store" });
        if (!response.ok) return;

        const data = await response.json();
        const report = String(data.report || "");
        const failedLogins = /sshd.*(failed password|authentication failure|invalid user)/i
            .test(report);

        const integrityWarning =
            Boolean(data.checks) && data.checks.fileIntegrity === "warning";

        securityEventActive = failedLogins || integrityWarning;

    } catch (error) {
        console.error("Could not read security state:", error);
    }
}

async function refreshDashboard() {
    await refreshSecurityState();
    await loadMetrics();
    await loadPrediction();
    await checkSecurityAlerts();
}

// ==========================================
// START SYSPET
// ==========================================

async function startSysPet() {
    await loadAlertHistory();
    await loadFatosa();
    await refreshDashboard();

    setInterval(refreshDashboard, REFRESH_INTERVAL);
}

startSysPet();

// ==========================================
// MAIN MENU NAVIGATION
// ==========================================

function setupMainNavigation() {
    const navLinks = document.querySelectorAll(".nav-link");
    const mainContent = document.querySelector(".main-content");

    const navigationTargets = {
        "Dashboard": null,
        "Monitoring": document.querySelector(".metrics-section"),
        "Mood Lab": document.querySelector(".mood-test-section"),
        "Security Center": document.querySelector(".alerts-section"),
        "Brain Center": document.querySelector(".brain-section")
    };

    navLinks.forEach(link => {
        const label = link.textContent.trim()
            .replace(/^[^\w]+/, "")
            .trim();

        if (!Object.prototype.hasOwnProperty.call(navigationTargets, label)) {
            return;
        }

        link.addEventListener("click", event => {
            const destination = link.getAttribute("href");

            // Allow navigation to separate HTML pages.
            if (destination && destination !== "#") {
                return;
            }

            // Keep the old section navigation for dashboard sections.
            event.preventDefault();

            navLinks.forEach(item => {
                item.classList.remove("active");
            });

            link.classList.add("active");

            const target = navigationTargets[label];

            if (label === "Dashboard") {
                mainContent.scrollTo({
                    top: 0,
                    behavior: "smooth"
                });
            } else if (target) {
                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }
        });
    });

    console.log("SysPet Main Navigation initialized!");
}

setupMainNavigation();

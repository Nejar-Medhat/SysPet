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
let ZOMBIE_FEVER_LIMIT = 3;

// Sleeping needs the CPU to stay quiet for several readings in a row.
let SLEEPING_CPU_LIMIT = 15;
let SLEEPING_READINGS = 18;
let CPU_TIRED_LIMIT = 50;

// The brief allows CPU usage or load average for Tired. This VM idles at
// load 3-4 and 8 busy loops push it to about 9.7, so 6 is where the queue
// is genuinely out of hand.
let LOAD_TIRED_LIMIT = 6;
let DISK_HUNGRY_LIMIT = 85;

let recentCpuReadings = [];
let securityEventActive = false;

function determineMood(metrics) {
    const cpu = Number(metrics.CPU);
    const ram = Number(metrics.RAM);
    const disk = Number(metrics.Disk);
    const zombies = Number(metrics.Zombie_Count);
    const load = Number(metrics.Load_1min);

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

    // Hungry is checked before Tired on purpose: a full disk does not fix
    // itself, while a busy CPU usually does. It also matters because the
    // browser alone keeps the CPU over 50 percent, so if Tired came first the
    // disk could fill up without Fatosa ever looking hungry.
    if (disk >= DISK_HUNGRY_LIMIT) {
        return {
            name: "Hungry",
            description: "The disk is almost full.",
            message: "I am getting hungry!"
        };
    }

    if (cpu >= CPU_TIRED_LIMIT || load >= LOAD_TIRED_LIMIT) {
        return {
            name: "Tired",
            description: cpu >= CPU_TIRED_LIMIT ? "The CPU is working hard." : "The load average is high, so work is queuing up.",
            message: "Phew... I need a break!"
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

// The mood the live readings give, ignoring the Brain's forecast.
let lastAutomaticMood = "Happy";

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
        description: "Zombie processes are piling up.",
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

// ==========================================
// Bonus: a sound when the mood changes
// ==========================================
// No audio file: two short notes from the WebAudio API. Browsers only allow
// sound after the user has interacted with the page, so the context is
// created on the first click and stays ready from then on.
let audioContext = null;
let lastAnnouncedMood = null;

document.addEventListener("click", function () {
    try {
        audioContext = audioContext ||
            new (window.AudioContext || window.webkitAudioContext)();
        if (audioContext.state === "suspended") {
            audioContext.resume();
        }
    } catch (error) {
        console.error("Could not start audio:", error);
    }
}, { once: true });

function playMoodBlip(moodName) {
    if (!audioContext || audioContext.state !== "running") return;

    try {
        const tones = {
            Happy: [523.25, 659.25],
            Tired: [392.00, 329.63],
            Hungry: [440.00, 349.23],
            Feverish: [587.33, 523.25],
            Scared: [392.00, 261.63],
            Worried: [493.88, 440.00],
            Sleeping: [329.63, 261.63]
        };

        const notes = tones[moodName] || [440, 440];
        const start = audioContext.currentTime;

        notes.forEach(function (frequency, index) {
            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();
            const at = start + index * 0.12;

            oscillator.type = "sine";
            oscillator.frequency.value = frequency;
            gain.gain.setValueAtTime(0.0001, at);
            gain.gain.exponentialRampToValueAtTime(0.07, at + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);

            oscillator.connect(gain);
            gain.connect(audioContext.destination);
            oscillator.start(at);
            oscillator.stop(at + 0.2);
        });
    } catch (error) {
        console.error("Could not play the mood sound:", error);
    }
}

function announceMoodChange(moodName) {
    const previous = lastAnnouncedMood;
    lastAnnouncedMood = moodName;

    // The first reading after a page load is not a change.
    if (previous === null || previous === moodName) return;

    playMoodBlip(moodName);
}

// ==========================================
// Bonus: the pet reacts to the time of day
// ==========================================
function timeOfDayLine() {
    const hour = new Date().getHours();

    if (hour < 6) return "It's late and I'm sleepy.";
    if (hour < 12) return "Good morning. I'm awake and watching.";
    if (hour < 18) return "Good afternoon. I'm keeping an eye on things.";
    return "Good evening. I'm still here.";
}

function showTimeOfDay() {
    const element = document.getElementById("time-of-day");
    if (element) {
        element.textContent = timeOfDayLine();
    }
}

let asciiFaces = null;
let asciiFacesLoading = false;
let asciiFacesFailed = false;

async function loadAsciiFaces() {
    if (asciiFaces || asciiFacesLoading || asciiFacesFailed) return;

    asciiFacesLoading = true;

    try {
        const response = await fetch("/api/faces", { cache: "no-store" });
        if (response.ok) {
            asciiFaces = await response.json();
        } else {
            asciiFacesFailed = true;
        }
    } catch (error) {
        asciiFacesFailed = true;
        console.error("Could not load the ASCII faces:", error);
    }

    asciiFacesLoading = false;
}

function showAsciiFace(moodName) {
    const element = document.getElementById("ascii-face");
    if (!element) return;

    if (!asciiFaces) {
        loadAsciiFaces().then(function () {
            showAsciiFace(moodName);
        });
        return;
    }

    element.textContent = asciiFaces[String(moodName).toUpperCase()] || "";
}

function checkDataFreshness(metrics) {
    const age = Number(metrics.data_age_seconds);

    if (!isFinite(age)) return;

    if (age > 60) {
        addAlert(
            "system",
            "The Senses stopped writing",
            "The last reading is " + Math.round(age) +
                " seconds old, so the collector may have stopped.",
            "system-stale-data"
        );
    } else {
        activeAlertKeys.delete("system-stale-data");
    }
}

function updateMood(metrics) {
    const automaticMood = determineMood(metrics);
    lastAutomaticMood = automaticMood.name;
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
    announceMoodChange(mood.name);
    showTimeOfDay();
    showAsciiFace(mood.name);
    checkDataFreshness(metrics);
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
                /sshd.*(failed password|invalid user)/i.test(line)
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

        // Only let the forecast change Fatosa's face when nothing is wrong
        // right now. A real Tired or Hungry beats a predicted one.
        if (
            !manualMoodOverride &&
            lastAutomaticMood === "Happy" &&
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

async function loadThresholds() {
    try {
        const response = await fetch("/api/thresholds", { cache: "no-store" });
        if (!response.ok) return;

        const data = await response.json();

        if (Number.isFinite(data.CPU_THRESHOLD)) {
            CPU_TIRED_LIMIT = data.CPU_THRESHOLD;
        }
        if (Number.isFinite(data.DISK_THRESHOLD)) {
            DISK_HUNGRY_LIMIT = data.DISK_THRESHOLD;
        }
        if (Number.isFinite(data.ZOMBIE_THRESHOLD)) {
            ZOMBIE_FEVER_LIMIT = data.ZOMBIE_THRESHOLD;
        }
        if (Number.isFinite(data.SLEEPING_CPU_LIMIT)) {
            SLEEPING_CPU_LIMIT = data.SLEEPING_CPU_LIMIT;
        }
        if (Number.isFinite(data.SLEEPING_READINGS)) {
            SLEEPING_READINGS = data.SLEEPING_READINGS;
        }
    } catch (error) {
        console.error("Could not read thresholds:", error.message);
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
    await loadThresholds();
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

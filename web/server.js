
const http = require("http");
const net = require("net");
const fs = require("fs");
const path = require("path");
const { readAchievements } = require("./achievement-data.js");

const PORT = 3000;
const GUARD_SOCKET_PATH = "/run/syspet-guard/guard.sock";
const GUARD_SCAN_COOLDOWN_MS = 10000;

let guardScanInProgress = false;
let lastGuardScanAt = 0;

// Data paths: Docker first, then local Ubuntu paths.
// Resolved on every read, not once at startup: on a fresh start the data
// volume can be mounted a moment after the process starts, and a path fixed
// at startup would point at the wrong file for the life of the container.
function logFile() {
    return fs.existsSync("/data/system.log")
        ? "/data/system.log"
        : path.resolve(__dirname, "../collector/system.log");
}

const PREDICTION_FILE = fs.existsSync("/brain/prediction.json")
    ? "/brain/prediction.json"
    : path.resolve(__dirname, "../brain/prediction.json");

function securityReportFile() {
    return fs.existsSync("/guard-reports/latest-report.txt")
        ? "/guard-reports/latest-report.txt"
        : path.resolve(__dirname, "../guard/reports/latest-report.txt");
}

const MIME_TYPES = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
    ".svg": "image/svg+xml"
};

function facesFile() {
    return fs.existsSync("/faces/ascii-faces.txt")
        ? "/faces/ascii-faces.txt"
        : path.resolve(__dirname, "../faces/ascii-faces.txt");
}

// The ASCII faces live in one file so the documentation and the dashboard
// cannot drift apart. Parse it into { MOOD: face }.
function readFaces() {
    const filePath = facesFile();

    if (!fs.existsSync(filePath)) {
        return {};
    }

    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    const faces = {};
    let current = null;
    let buffer = [];

    function flush() {
        if (current) {
            while (buffer.length && buffer[buffer.length - 1].trim() === "") {
                buffer.pop();
            }
            while (buffer.length && buffer[0].trim() === "") {
                buffer.shift();
            }
            faces[current] = buffer.join("\n");
        }
        buffer = [];
    }

    lines.forEach(function (line) {
        const heading = line.match(/^\d+\.\s*([A-Za-z]+)\s*$/);

        if (heading) {
            flush();
            current = heading[1].toUpperCase();
            return;
        }

        if (current && !/^Drawn by:/i.test(line)) {
            buffer.push(line);
        }
    });

    flush();
    return faces;
}

function fileAgeSeconds(filePath) {
    try {
        if (!fs.existsSync(filePath)) {
            return null;
        }
        return Math.round((Date.now() - fs.statSync(filePath).mtimeMs) / 1000);
    } catch (error) {
        return null;
    }
}

function readMetrics() {
    if (!fs.existsSync(logFile())) {
        return null;
    }

    const content = fs.readFileSync(logFile(), "utf8").trim();
    const lines = content.split(/\r?\n/);

    if (lines.length < 2) {
        return null;
    }

    const headers = lines[0].split(",");
    const values = lines[lines.length - 1].split(",");

    if (headers.length !== values.length) {
        return null;
    }

    const metrics = {};

    headers.forEach(function (header, index) {
        metrics[header.trim()] = values[index].trim();
    });

    return metrics;
}

function quietSeconds() {
    if (!fs.existsSync(logFile())) {
        return 0;
    }

    const lines = fs.readFileSync(logFile(), "utf8").trim().split(/\r?\n/);

    if (lines.length < 2) {
        return 0;
    }

    const headers = lines[0].split(",").map(function (header) {
        return header.trim();
    });
    const cpuIndex = headers.indexOf("CPU");
    const timeIndex = headers.indexOf("Timestamp");

    if (cpuIndex < 0 || timeIndex < 0) {
        return 0;
    }

    const limits = readThresholds() || {};
    const quietCpu = Number(limits.SLEEPING_CPU_LIMIT);
    const cpuLimit = Number.isFinite(quietCpu) ? quietCpu : 15;

    function rowTime(cells) {
        return Date.parse(String(cells[timeIndex]).trim().replace(" ", "T"));
    }

    const lastTime = rowTime(lines[lines.length - 1].split(","));

    if (!Number.isFinite(lastTime)) {
        return 0;
    }

    for (let i = lines.length - 1; i >= 1; i -= 1) {
        const cells = lines[i].split(",");
        const cpu = Number(cells[cpuIndex]);

        if (!Number.isFinite(cpu) || cpu >= cpuLimit) {
            const stopTime = rowTime(cells);

            return Number.isFinite(stopTime)
                ? Math.max(0, Math.round((lastTime - stopTime) / 1000))
                : 0;
        }
    }

    const firstTime = rowTime(lines[1].split(","));

    return Number.isFinite(firstTime)
        ? Math.max(0, Math.round((lastTime - firstTime) / 1000))
        : 0;
}

function readPrediction() {
    if (!fs.existsSync(PREDICTION_FILE)) {
        return null;
    }

    try {
        return JSON.parse(fs.readFileSync(PREDICTION_FILE, "utf8"));
    } catch (error) {
        console.error("Prediction JSON error:", error.message);
        return null;
    }
}

function readSecurityReport() {
    if (!fs.existsSync(securityReportFile())) {
        return null;
    }

    try {
        const report = fs.readFileSync(securityReportFile(), "utf8");
        const fileInfo = fs.statSync(securityReportFile());

        return {
            status: "available",
            lastUpdated: fileInfo.mtime.toISOString(),
            checks: {
                listeningPorts: report.includes("Security Check 1: Listening Ports"),
                failedLogins: report.includes("Failed password"),
                highCPUProcesses: report.includes("Security Check 3: High CPU Process Review"),
                fileIntegrity: report.includes("Status: SAFE")
                    ? "safe"
                    : report.includes("Status: WARNING")
                        ? "warning"
                        : "unknown"
            },
            report: report
        };
    } catch (error) {
        console.error("Security report error:", error.message);
        return null;
    }
}


function readHourlyReport() {
    if (!fs.existsSync(logFile())) {
        return null;
    }

    try {
        const content = fs.readFileSync(logFile(), "utf8").trim();
        const lines = content.split(/\r?\n/);

        if (lines.length < 2) return null;

        const headers = lines[0].split(",");
        const rows = lines.slice(1).map(line => {
            const values = line.split(",");
            const row = {};

            headers.forEach((header, index) => {
                row[header.trim()] = values[index];
            });

            return row;
        }).filter(row => row.Timestamp && !isNaN(Date.parse(row.Timestamp.replace(" ", "T"))));

        const now = Date.now();
        const oneHourAgo = now - 60 * 60 * 1000;

        const recent = rows.filter(row => {
            const time = Date.parse(row.Timestamp.replace(" ", "T"));
            return time >= oneHourAgo && time <= now;
        });

        if (recent.length === 0) {
            return {
                error: "No system readings were recorded during the last hour."
            };
        }

        function numbers(key) {
            return recent.map(row => Number(row[key])).filter(value => !isNaN(value));
        }

        function average(values) {
            if (!values.length) return 0;
            return values.reduce((sum, value) => sum + value, 0) / values.length;
        }

        const cpu = numbers("CPU");
        const ram = numbers("RAM");
        const disk = numbers("Disk");
        const load1 = numbers("Load_1min");
        const load5 = numbers("Load_5min");
        const load15 = numbers("Load_15min");
        const zombies = numbers("Zombie_Count");

        const first = recent[0];
        const last = recent[recent.length - 1];

        const rxDifference = Number(last.Network_RX_Bytes) - Number(first.Network_RX_Bytes);
        const txDifference = Number(last.Network_TX_Bytes) - Number(first.Network_TX_Bytes);

        return {
            status: "available",
            generatedAt: new Date().toISOString(),
            period: "Last 60 Minutes",
            startTime: first.Timestamp,
            endTime: last.Timestamp,
            sampleCount: recent.length,
            series: recent
                .filter(
                    (row, index) =>
                        index % Math.max(1, Math.ceil(recent.length / 60)) === 0
                )
                .map((row) => ({
                    t: row.Timestamp,
                    cpu: Number(row.CPU),
                    ram: Number(row.RAM)
                })),
            metrics: {
                cpuAverage: Number(average(cpu).toFixed(2)),
                cpuMaximum: Number(Math.max(...cpu).toFixed(2)),
                ramAverage: Number(average(ram).toFixed(2)),
                ramMaximum: Number(Math.max(...ram).toFixed(2)),
                diskAverage: Number(average(disk).toFixed(2)),
                load1Average: Number(average(load1).toFixed(2)),
                load5Average: Number(average(load5).toFixed(2)),
                load15Average: Number(average(load15).toFixed(2)),
                networkReceivedBytes: Math.max(0, rxDifference),
                networkSentBytes: Math.max(0, txDifference),
                zombieMaximum: zombies.length ? Math.max(...zombies) : 0,
                readingsWithZombies: zombies.filter(value => value > 0).length
            }
        };
    } catch (error) {
        console.error("Hourly report error:", error.message);
        return null;
    }
}

function sendJSON(response, data, statusCode) {
    response.writeHead(statusCode || 200, {
        "Content-Type": "application/json"
    });

    response.end(JSON.stringify(data));
}


const ALERTS_FILE = path.join(__dirname, "alerts.log");

// The Senses raise the threshold alerts themselves and write them next to
// their own log, which is mounted here read-only. Reading both files means
// an alert still exists when no browser is open.
const SENSES_ALERTS_FILE = "/data/alerts.log";

function readThresholds() {
    const file = "/config/thresholds.env";
    const thresholds = {};

    if (!fs.existsSync(file)) return thresholds;

    try {
        fs.readFileSync(file, "utf8")
            .split(/\r?\n/)
            .filter(line => line && !line.trim().startsWith("#"))
            .forEach(line => {
                const [key, value] = line.split("=");
                if (key && value !== undefined) {
                    thresholds[key.trim()] = Number(value.trim());
                }
            });
    } catch (error) {
        console.error("Thresholds read error:", error.message);
    }

    return thresholds;
}

function readAlertLines(file) {
    if (!fs.existsSync(file)) return [];

    try {
        return fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean);
    } catch (error) {
        console.error("Alerts read error:", error.message);
        return [];
    }
}

function readAlerts() {
    const lines = [
        ...readAlertLines(ALERTS_FILE),
        ...readAlertLines(SENSES_ALERTS_FILE)
    ];

    return lines
        .map(line => {
            try {
                return JSON.parse(line);
            } catch (error) {
                return null;
            }
        })
        .filter(Boolean)
        .sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)))
        .slice(-5)
        .reverse();
}

function handleAlertPost(request, response) {
    if (request.method !== "POST") {
        response.setHeader("Allow", "GET, POST");
        return sendJSON(response, {
            success: false,
            error: "Only GET and POST are allowed."
        }, 405);
    }

    const origin = request.headers.origin;

    if (origin) {
        try {
            const parsedOrigin = new URL(origin);

            if (
                parsedOrigin.host !== request.headers.host ||
                !["http:", "https:"].includes(parsedOrigin.protocol)
            ) {
                return sendJSON(response, {
                    success: false,
                    error: "Request origin is not allowed."
                }, 403);
            }
        } catch (error) {
            return sendJSON(response, {
                success: false,
                error: "Invalid request origin."
            }, 403);
        }
    }

    let body = "";

    request.on("data", chunk => {
        body += chunk.toString("utf8");

        if (Buffer.byteLength(body, "utf8") > 8192) {
            request.destroy();
        }
    });

    request.on("end", () => {
        try {
            const alert = JSON.parse(body);

            const allowedTypes = ["system", "prediction", "security"];

            if (
                !alert ||
                !allowedTypes.includes(alert.type) ||
                typeof alert.title !== "string" ||
                typeof alert.message !== "string" ||
                alert.title.length === 0 ||
                alert.title.length > 150 ||
                alert.message.length === 0 ||
                alert.message.length > 1000
            ) {
                return sendJSON(response, {
                    success: false,
                    error: "Invalid alert data."
                }, 400);
            }

            const record = {
                timestamp: new Date().toISOString(),
                type: alert.type,
                title: alert.title,
                message: alert.message,
                key: typeof alert.key === "string"
                    ? alert.key.slice(0, 200)
                    : ""
            };

            fs.appendFile(
                ALERTS_FILE,
                JSON.stringify(record) + "\n",
                "utf8",
                error => {
                    if (error) {
                        console.error("Alert save error:", error.message);
                        return sendJSON(response, {
                            success: false,
                            error: "Could not save alert."
                        }, 500);
                    }

                    return sendJSON(response, {
                        success: true,
                        alert: record
                    });
                }
            );
        } catch (error) {
            return sendJSON(response, {
                success: false,
                error: "Invalid JSON request."
            }, 400);
        }
    });
}

function requestGuardScan() {
    return new Promise(function (resolve, reject) {
        const client = net.createConnection(GUARD_SOCKET_PATH);
        let responseText = "";
        let settled = false;

        function finish(error, result) {
            if (settled) return;
            settled = true;

            if (error) {
                reject(error);
            } else {
                resolve(result);
            }
        }

        client.setTimeout(70000);

        client.on("connect", function () {
            client.write('{"action":"scan"}\n');
        });

        client.on("data", function (chunk) {
            responseText += chunk.toString("utf8");

            if (responseText.length > 1024 * 1024) {
                finish(new Error("Guard response exceeded the size limit."));
                client.destroy();
                return;
            }

            const newlineIndex = responseText.indexOf("\n");

            if (newlineIndex !== -1) {
                try {
                    const result = JSON.parse(
                        responseText.substring(0, newlineIndex)
                    );

                    finish(null, result);
                    client.end();
                } catch (error) {
                    finish(new Error("Guard returned an invalid response."));
                    client.destroy();
                }
            }
        });

        client.on("timeout", function () {
            finish(new Error("Guard scan timed out."));
            client.destroy();
        });

        client.on("error", function (error) {
            finish(new Error("Cannot connect to Guard Service: " + error.message));
        });

        client.on("end", function () {
            if (!settled) {
                finish(new Error("Guard closed the connection without a response."));
            }
        });
    });
}


// ---- Mood history for the dashboard strip ----
// One small JSON file next to the server. It starts empty: history can only
// be recorded from the moment this runs, so the strip fills up over the next
// twelve hours instead of being back-filled with guesses.
const MOOD_HISTORY_FILE = path.join(__dirname, "mood-history.json");
// If the app folder is not writable the strip still works, but the history
// then lives in the container's /tmp and is lost when the container restarts.
const MOOD_HISTORY_FALLBACK = path.join("/tmp", "syspet-mood-history.json");
const MOOD_HISTORY_WINDOW_MS = 12 * 60 * 60 * 1000;
const MOOD_HEARTBEAT_MS = 5 * 60 * 1000;
const MOOD_NAMES = ["Happy", "Tired", "Hungry", "Feverish", "Scared", "Worried", "Sleeping"];
let moodHistoryOnFallback = false;

function moodHistoryPath() {
    return moodHistoryOnFallback ? MOOD_HISTORY_FALLBACK : MOOD_HISTORY_FILE;
}

function readMoodHistory() {
    const moodFile = moodHistoryPath();

    if (!fs.existsSync(moodFile)) {
        return [];
    }

    try {
        const parsed = JSON.parse(fs.readFileSync(moodFile, "utf8"));
        return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
        console.error("Mood history read error:", error.message);
        return [];
    }
}

function trimMoodHistory(entries, now) {
    return entries.filter(function (entry) {
        const stamp = Date.parse(entry.t);
        return Number.isFinite(stamp) && now - stamp <= MOOD_HISTORY_WINDOW_MS;
    });
}

function saveMoodHistory(entries, done) {
    fs.writeFile(moodHistoryPath(), JSON.stringify(entries), "utf8", function (error) {
        if (!error) {
            return done(null);
        }

        const blocked = error.code === "EACCES" || error.code === "EPERM"
            || error.code === "EROFS" || error.code === "ENOENT";

        if (!moodHistoryOnFallback && blocked) {
            moodHistoryOnFallback = true;
            console.warn("Mood history: " + MOOD_HISTORY_FILE
                + " is not writable, using " + MOOD_HISTORY_FALLBACK + " instead.");
            return saveMoodHistory(entries, done);
        }

        done(error);
    });
}

const server = http.createServer(function (request, response) {
    const requestURL = new URL(request.url, "http://localhost");

    if (requestURL.pathname === "/api/alerts") {
        if (request.method === "GET") {
            return sendJSON(response, {
                success: true,
                alerts: readAlerts()
            });
        }

        return handleAlertPost(request, response);
    }

    if (requestURL.pathname === "/api/health") {
        return sendJSON(response, {
            status: "online",
            service: "SysPet Web Server"
        });
    }

    // ---- Collector CSV tail (dashboard) ----
    if (requestURL.pathname === "/api/collector-tail") {
        const tailFile = logFile();

        if (!fs.existsSync(tailFile)) {
            return sendJSON(response, {
                error: "Collector data is not available yet."
            }, 503);
        }

        const tailLines = fs.readFileSync(tailFile, "utf8").trim().split(/\r?\n/);
        const tailHeaders = (tailLines[0] || "")
            .split(",")
            .map(function (name) { return name.trim(); });

        const tailRows = tailLines
            .slice(1)
            .slice(-5)
            .reverse()
            .map(function (line) {
                const values = line.split(",");
                const row = {};

                tailHeaders.forEach(function (name, index) {
                    row[name] = (values[index] || "").trim();
                });

                return row;
            });

        return sendJSON(response, {
            headers: tailHeaders,
            rows: tailRows,
            total_rows: Math.max(0, tailLines.length - 1)
        });
    }

    // ---- Mood history (dashboard) ----
    if (requestURL.pathname === "/api/mood-history") {
        if (request.method === "POST") {
            let moodBody = "";

            request.on("data", function (chunk) {
                moodBody += chunk.toString("utf8");

                if (Buffer.byteLength(moodBody, "utf8") > 1024) {
                    request.destroy();
                }
            });

            request.on("end", function () {
                try {
                    const payload = JSON.parse(moodBody);
                    const mood = payload && typeof payload.mood === "string"
                        ? payload.mood.trim()
                        : "";

                    if (!MOOD_NAMES.includes(mood)) {
                        return sendJSON(response, {
                            success: false,
                            error: "Unknown mood."
                        }, 400);
                    }

                    const now = Date.now();
                    const history = trimMoodHistory(readMoodHistory(), now);
                    const last = history[history.length - 1];
                    const changed = !last || last.mood !== mood;
                    const stale = !last || now - Date.parse(last.t) > MOOD_HEARTBEAT_MS;

                    if (changed || stale) {
                        history.push({
                            t: new Date(now).toISOString(),
                            mood: mood
                        });
                    }

                    const kept = trimMoodHistory(history, now);

                    saveMoodHistory(kept, function (error) {
                        if (error) {
                            console.error("Mood history save error:", error.message);
                            return sendJSON(response, {
                                success: false,
                                error: "Could not save mood history."
                            }, 500);
                        }

                        return sendJSON(response, {
                            success: true,
                            entries: kept.length,
                            storage: moodHistoryOnFallback ? "tmp" : "app"
                        });
                    });
                } catch (error) {
                    return sendJSON(response, {
                        success: false,
                        error: "Invalid JSON request."
                    }, 400);
                }
            });

            return;
        }

        const now = Date.now();

        return sendJSON(response, {
            entries: trimMoodHistory(readMoodHistory(), now),
            window_hours: 12,
            storage: moodHistoryOnFallback ? "tmp" : "app"
        });
    }

    if (requestURL.pathname === "/api/metrics") {
        const metrics = readMetrics();

        if (!metrics) {
            return sendJSON(response, {
                error: "System data is not available yet."
            }, 503);
        }

        return sendJSON(response, Object.assign({}, metrics, {
            data_age_seconds: fileAgeSeconds(logFile()),
            quiet_seconds: quietSeconds()
        }));
    }

    if (requestURL.pathname === "/api/faces") {
        return sendJSON(response, readFaces());
    }

    if (requestURL.pathname === "/api/thresholds") {
        return sendJSON(response, readThresholds());
    }

    if (requestURL.pathname === "/api/prediction") {
        const prediction = readPrediction();

        if (!prediction) {
            return sendJSON(response, {
                error: "Prediction is not available yet."
            }, 503);
        }

        return sendJSON(response, Object.assign({}, prediction, {
            prediction_age_seconds: fileAgeSeconds(PREDICTION_FILE)
        }));
    }

    // Achievements (bonus): every badge from real files.
    if (requestURL.pathname === "/api/achievements") {
      return sendJSON(response, readAchievements({
        log: logFile(),
        guardReport: securityReportFile(),
        prediction: PREDICTION_FILE
      }));
    }

    if (requestURL.pathname === "/api/report") {
        const report = readHourlyReport();

        if (!report) {
            return sendJSON(response, {
                error: "Hourly report is not available."
            }, 503);
        }

        if (report.error) {
            return sendJSON(response, report, 503);
        }

        return sendJSON(response, report);
    }

    if (requestURL.pathname === "/api/security/scan") {
        if (request.method !== "POST") {
            response.setHeader("Allow", "POST");
            return sendJSON(response, {
                success: false,
                error: "Only POST requests are allowed."
            }, 405);
        }

        if (Number(request.headers["content-length"] || 0) > 0 ||
            request.headers["transfer-encoding"]) {
            return sendJSON(response, {
                success: false,
                error: "This endpoint does not accept a request body."
            }, 400);
        }

        const origin = request.headers.origin;

        if (origin) {
            try {
                const parsedOrigin = new URL(origin);

                if (
                    parsedOrigin.host !== request.headers.host ||
                    !["http:", "https:"].includes(parsedOrigin.protocol)
                ) {
                    return sendJSON(response, {
                        success: false,
                        error: "Request origin is not allowed."
                    }, 403);
                }
            } catch (error) {
                return sendJSON(response, {
                    success: false,
                    error: "Invalid request origin."
                }, 403);
            }
        }

        if (guardScanInProgress) {
            return sendJSON(response, {
                success: false,
                error: "A security scan is already running."
            }, 409);
        }

        if (Date.now() - lastGuardScanAt < GUARD_SCAN_COOLDOWN_MS) {
            return sendJSON(response, {
                success: false,
                error: "Please wait before starting another security scan."
            }, 429);
        }

        guardScanInProgress = true;
        lastGuardScanAt = Date.now();

        requestGuardScan()
            .then(function (result) {
                return sendJSON(
                    response,
                    result,
                    result.success ? 200 : 502
                );
            })
            .catch(function (error) {
                console.error("Guard Scan Error:", error.message);

                return sendJSON(response, {
                    success: false,
                    error: error.message
                }, 503);
            })
            .finally(function () {
                guardScanInProgress = false;
            });

        return;
    }

    if (requestURL.pathname === "/api/security") {
        const security = readSecurityReport();

        if (!security) {
            return sendJSON(response, {
                error: "Security report is not available yet."
            }, 503);
        }

        return sendJSON(response, security);
    }

    if (requestURL.pathname === "/alerts.log") {
        response.writeHead(403);
        return response.end("Forbidden");
    }

    const requestedPath = requestURL.pathname === "/"
        ? "index.html"
        : requestURL.pathname.substring(1);

    const filePath = path.resolve(__dirname, requestedPath);

    if (!filePath.startsWith(__dirname + path.sep)) {
        response.writeHead(403);
        return response.end("Forbidden");
    }

    fs.readFile(filePath, function (error, content) {
        if (error) {
            response.writeHead(404);
            return response.end("File not found");
        }

        const extension = path.extname(filePath);

        response.writeHead(200, {
            "Content-Type": MIME_TYPES[extension] || "application/octet-stream"
        });

        response.end(content);
    });
});

server.listen(PORT, "0.0.0.0", function () {
    console.log("================================");
    console.log("       SysPet Web Server");
    console.log("================================");
    console.log("Server running on port " + PORT);
    console.log("Dashboard: http://localhost:" + PORT);
    console.log("Metrics API: http://localhost:" + PORT + "/api/metrics");
    console.log("Prediction API: http://localhost:" + PORT + "/api/prediction");
});

// ==========================================================
// Pet memory: GET /api/memory
// Appended block. Everything above this line is untouched. It puts one
// extra JSON route in front of the request handler that is already running,
// so the server does not need to be rebuilt. Delete these lines to undo it.
// ==========================================================
(function () {
    if (global.__syspetPetMemoryRoute) {
        return;
    }

    try {
        const fs = require("fs");
        const path = require("path");

        if (typeof server === "undefined" || !server || typeof server.listeners !== "function") {
            console.error("Pet memory route: no http server in scope, route not registered.");
            return;
        }

        function memoryLogFile() {
            return fs.existsSync("/data/system.log")
                ? "/data/system.log"
                : path.resolve(__dirname, "../collector/system.log");
        }

        // What Fatosa remembers about the week: every reading in the log is
        // grouped by the weekday it was taken on, then averaged.
        function readMemory() {
            const file = memoryLogFile();

            if (!fs.existsSync(file)) {
                return null;
            }

            try {
                const content = fs.readFileSync(file, "utf8").trim();

                if (!content) {
                    return null;
                }

                const lines = content.split(/\r?\n/);
                const headers = lines[0].split(",");
                const stampIndex = headers.findIndex(name => name.trim() === "Timestamp");
                const cpuIndex = headers.findIndex(name => name.trim() === "CPU");

                if (stampIndex === -1 || cpuIndex === -1) {
                    return null;
                }

                const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
                const buckets = dayNames.map(name => ({ name: name, total: 0, count: 0 }));
                const dates = new Set();
                let readings = 0;

                for (let index = 1; index < lines.length; index += 1) {
                    const values = lines[index].split(",");
                    const stamp = (values[stampIndex] || "").trim();
                    const cpu = Number(values[cpuIndex]);

                    if (!stamp || !Number.isFinite(cpu)) {
                        continue;
                    }

                    const time = Date.parse(stamp.replace(" ", "T"));

                    if (!Number.isFinite(time)) {
                        continue;
                    }

                    const bucket = buckets[new Date(time).getDay()];

                    bucket.total += cpu;
                    bucket.count += 1;
                    dates.add(stamp.slice(0, 10));
                    readings += 1;
                }

                const known = buckets
                    .filter(bucket => bucket.count > 0)
                    .map(bucket => ({
                        day: bucket.name,
                        averageCpu: Number((bucket.total / bucket.count).toFixed(2)),
                        readings: bucket.count
                    }))
                    .sort((left, right) => right.averageCpu - left.averageCpu);

                if (!known.length) {
                    return null;
                }

                return {
                    status: "available",
                    worstDay: known[0].day,
                    worstAverageCpu: known[0].averageCpu,
                    readings: readings,
                    daysOfHistory: dates.size,
                    runnerUpDay: known.length > 1 ? known[1].day : null,
                    runnerUpAverageCpu: known.length > 1 ? known[1].averageCpu : null
                };
            } catch (error) {
                console.error("Pet memory error:", error.message);
                return null;
            }
        }

        // The handler the server was built with stays exactly as it is: this
        // one answers /api/memory and hands everything else straight to it.
        const previousListeners = server.listeners("request");

        server.removeAllListeners("request");

        server.on("request", function petMemoryRoute(request, response) {
            const pathname = String(request.url || "").split("?")[0];

            if (pathname !== "/api/memory") {
                previousListeners.forEach(function (listener) {
                    listener.call(server, request, response);
                });
                return;
            }

            const memory = readMemory();

            if (!memory) {
                response.writeHead(503, { "Content-Type": "application/json" });
                response.end(JSON.stringify({ error: "Fatosa has no memory of a full day yet." }));
                return;
            }

            response.writeHead(200, { "Content-Type": "application/json" });
            response.end(JSON.stringify(memory));
        });

        global.__syspetPetMemoryRoute = true;
        console.log("Pet memory API: http://localhost:" + PORT + "/api/memory");
    } catch (error) {
        console.error("Pet memory route error:", error.message);
    }
})();

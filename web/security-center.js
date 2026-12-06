const SECURITY_API = "/api/security";
const SECURITY_SCAN_API = "/api/security/scan";

const elements = {
    connection: document.getElementById("security-connection"),
    lastScan: document.getElementById("last-scan"),
    ports: document.getElementById("ports-status"),
    logins: document.getElementById("login-status"),
    cpu: document.getElementById("cpu-process-status"),
    integrity: document.getElementById("integrity-status"),
    report: document.getElementById("security-report"),
    error: document.getElementById("security-error"),
    refresh: document.getElementById("refresh-security")
};

function setStatus(element, message, type) {
    element.textContent = message;
    element.className = "security-status " + type;
}

function formatDate(dateValue) {
    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "Unknown";
    }

    return date.toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "medium"
    });
}

function displaySecurityReport(data) {
    const checks = data.checks;

    setStatus(
        elements.ports,
        checks.listeningPorts ? "Available" : "Not Available",
        checks.listeningPorts ? "status-ok" : "status-warning"
    );

    setStatus(
        elements.logins,
        checks.failedLogins ? "Records Available" : "No Records Available",
        checks.failedLogins ? "status-warning" : "status-ok"
    );

    setStatus(
        elements.cpu,
        checks.highCPUProcesses ? "Available" : "Not Available",
        checks.highCPUProcesses ? "status-ok" : "status-warning"
    );

    const integrity = checks.fileIntegrity;

    if (integrity === "safe") {
        setStatus(elements.integrity, "SAFE", "status-ok");
    } else if (integrity === "warning") {
        setStatus(elements.integrity, "WARNING", "status-warning");
    } else {
        setStatus(elements.integrity, "Unknown", "status-warning");
    }

    elements.report.textContent = data.report || "No report content.";
    elements.lastScan.textContent =
        "Last scan: " + formatDate(data.lastUpdated);

    elements.connection.textContent = "Connected";
    elements.error.textContent = "";
}

async function loadSecurityReport(manageButton = true) {
    elements.connection.textContent = "Connecting...";

    if (manageButton) {
        elements.refresh.disabled = true;
        elements.refresh.textContent = "Loading report...";
    }

    try {
        const response = await fetch(SECURITY_API, {
            cache: "no-store"
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Security report unavailable.");
        }

        displaySecurityReport(data);
        return true;

    } catch (error) {
        elements.connection.textContent = "Disconnected";
        elements.lastScan.textContent = "Security report unavailable.";
        elements.report.textContent = "Unable to load the security report.";
        elements.error.textContent = error.message;

        console.error("Security Center Error:", error);
        return false;

    } finally {
        if (manageButton) {
            elements.refresh.disabled = false;
            elements.refresh.textContent = "↻ Run Security Scan";
        }
    }
}

async function runSecurityScan() {
    elements.refresh.disabled = true;
    elements.refresh.textContent = "Scanning...";
    elements.connection.textContent = "Running security scan...";
    elements.error.textContent = "";

    try {
        const response = await fetch(SECURITY_SCAN_API, {
            method: "POST",
            cache: "no-store"
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(
                result.error || "Security scan could not be completed."
            );
        }

        const reportLoaded = await loadSecurityReport(false);

        if (!reportLoaded) {
            throw new Error(
                "Scan completed, but the updated report could not be loaded."
            );
        }

        elements.connection.textContent = "Connected";

    } catch (error) {
        elements.connection.textContent = "Scan failed";
        elements.error.textContent = error.message;

        console.error("Guard Scan Error:", error);

    } finally {
        elements.refresh.disabled = false;
        elements.refresh.textContent = "↻ Run Security Scan";
    }
}

elements.refresh.addEventListener("click", runSecurityScan);

loadSecurityReport();

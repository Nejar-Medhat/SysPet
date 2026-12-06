// ==========================================
// SysPet - Settings Controller
// ==========================================

document.addEventListener("DOMContentLoaded", () => {

    const settingIds = [
        "show-fatosa",
        "system-alerts",
        "security-alerts",
        "prediction-alerts"
    ];

    const refreshInterval = document.getElementById("refresh-interval");

    // Restore saved checkbox preferences
    settingIds.forEach(id => {
        const element = document.getElementById(id);
        const savedValue = localStorage.getItem("syspet-" + id);

        if (element && savedValue !== null) {
            element.checked = savedValue === "true";
        }

        if (element) {
            element.addEventListener("change", () => {
                localStorage.setItem(
                    "syspet-" + id,
                    element.checked
                );

                if (id === "show-fatosa") {
                    updateFatosaVisibility(element.checked);
                }
            });
        }
    });

    // Restore refresh interval
    const savedInterval = localStorage.getItem(
        "syspet-refresh-interval"
    );

    if (refreshInterval) {
        if (savedInterval) {
            refreshInterval.value = savedInterval;
        }

        refreshInterval.addEventListener("change", () => {
            localStorage.setItem(
                "syspet-refresh-interval",
                refreshInterval.value
            );
        });
    }

    // Apply Fatosa visibility on page load
    const fatosaToggle = document.getElementById("show-fatosa");

    if (fatosaToggle) {
        updateFatosaVisibility(fatosaToggle.checked);
    }

    function updateFatosaVisibility(isVisible) {
        const mascot = document.querySelector(".settings-mascot");

        if (mascot) {
            mascot.style.display = isVisible ? "block" : "none";
        }
    }

    console.log("SysPet Settings loaded successfully!");
});

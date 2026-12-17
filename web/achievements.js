// Achievements (bonus): the badges come from /api/achievements, not from the page.
const BADGE_BY_TITLE = {
    "First Launch": "first-launch",
    "System Watcher": "system-watcher",
    "Guardian": "guardian",
    "Future Thinker": "future-thinker",
    "Pet Companion": "pet-companion",
    "Report Master": "report-master",
    "Always Active": "always-active",
    "Fever Free": "fever-free",
    "SysPet Expert": "syspet-expert"
};

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function applyBadges(badges) {
    const byId = {};

    badges.forEach(function (badge) {
        byId[badge.id] = badge;
    });

    document.querySelectorAll(".achievement-card").forEach(function (card) {
        const title = card.querySelector("h3");
        const id = title ? BADGE_BY_TITLE[title.textContent.trim()] : null;
        const badge = id ? byId[id] : null;
        const unlocked = Boolean(badge && badge.unlocked);

        card.classList.toggle("unlocked", unlocked);
        card.classList.toggle("locked", !unlocked);

        const status = card.querySelector(".badge-status");

        if (status) {
            status.textContent = unlocked ? "UNLOCKED" : "LOCKED";
        }

        const description = card.querySelector("p");

        if (description && badge) {
            description.textContent = badge.detail;
        }
    });
}

function updateProgress(total, unlocked) {
    const percentage = total > 0 ? Math.round((unlocked / total) * 100) : 0;
    const fill = document.getElementById("progress-fill");

    setText("unlocked-count", unlocked);
    setText("total-count", total);
    setText("progress-percent", percentage + "%");
    setText("progress-description", unlocked + " of " + total + " achievements unlocked from real data.");

    if (fill) {
        fill.style.width = percentage + "%";
    }
}

async function loadAchievements() {
    const cards = document.querySelectorAll(".achievement-card");

    try {
        const response = await fetch("/api/achievements");

        if (!response.ok) {
            throw new Error("Server returned HTTP " + response.status);
        }

        const data = await response.json();

        applyBadges(data.badges || []);
        updateProgress(cards.length, data.unlockedCount || 0);
    } catch (error) {
        console.error("Achievements error:", error);
        setText("progress-description", "Could not load the achievements: " + error.message);
    }
}

document.addEventListener("DOMContentLoaded", loadAchievements);

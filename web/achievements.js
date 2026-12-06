// ==========================================
// SysPet - Achievements Controller
// ==========================================

function updateAchievements() {
    const achievements = document.querySelectorAll(".achievement-card");

    const unlocked = document.querySelectorAll(
        ".achievement-card.unlocked"
    ).length;

    const total = achievements.length;

    const percentage = total > 0
        ? (unlocked / total) * 100
        : 0;

    const unlockedElement = document.getElementById("unlocked-count");
    const totalElement = document.getElementById("total-count");
    const percentageElement = document.getElementById("progress-percent");
    const progressFill = document.getElementById("progress-fill");
    const progressDescription = document.getElementById("progress-description");

    if (unlockedElement) {
        unlockedElement.textContent = unlocked;
    }

    if (totalElement) {
        totalElement.textContent = total;
    }

    if (percentageElement) {
        percentageElement.textContent = percentage + "%";
    }

    if (progressFill) {
        progressFill.style.width = percentage + "%";
    }

    if (progressDescription) {
        progressDescription.textContent =
            unlocked + " of " + total +
            " achievements unlocked. Keep exploring SysPet!";
    }
}

document.addEventListener("DOMContentLoaded", updateAchievements);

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

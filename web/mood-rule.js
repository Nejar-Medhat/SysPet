// ==========================================
// SysPet - the mood rule, in one place
// The Dashboard (app.js) and the Mood Lab (mood-lab.js) both decide Fatosa's
// mood from the same live readings, so the rule lives here and nowhere else.
// ==========================================
window.SysPetMoodRule = (function () {
    // Sleeping means the machine itself has been quiet. The server measures
    // that from the collector log, so reloading a page cannot reset it.
    const QUIET_SECONDS = 180;

    const defaults = {
        zombies: 3,
        disk: 85,
        cpu: 50,
        load: 6,
        sleepingCpu: 15,
        sleepingReadings: 18
    };

    function limitsFrom(given) {
        const limits = {};

        Object.keys(defaults).forEach(function (key) {
            const value = Number(given && given[key]);

            limits[key] = Number.isFinite(value) ? value : defaults[key];
        });

        return limits;
    }

    function decide(metrics, state) {
        const context = state || {};
        const limits = limitsFrom(context.limits);
        const recent = Array.isArray(context.recentCpuReadings)
            ? context.recentCpuReadings
            : [];

        const cpu = Number(metrics && metrics.CPU);
        const disk = Number(metrics && metrics.Disk);
        const zombies = Number(metrics && metrics.Zombie_Count);
        const load = Number(metrics && metrics.Load_1min);

        if (context.securityEventActive) {
            return {
                name: "Scared",
                description: "The Guard Dog reported a security event.",
                message: "Something unusual is happening!"
            };
        }

        if (zombies >= limits.zombies) {
            return {
                name: "Feverish",
                description: "Zombie processes are piling up.",
                message: "I am feeling feverish!"
            };
        }

        // Hungry is checked before Tired on purpose: a full disk does not fix
        // itself, while a busy CPU usually does.
        if (disk >= limits.disk) {
            return {
                name: "Hungry",
                description: "The disk is almost full.",
                message: "I am getting hungry!"
            };
        }

        if (cpu >= limits.cpu || load >= limits.load) {
            return {
                name: "Tired",
                description: cpu >= limits.cpu
                    ? "The CPU is working hard."
                    : "The load average is high, so work is queuing up.",
                message: "Phew... I need a break!"
            };
        }

        const quiet = Number(metrics && metrics.quiet_seconds);
        const quietEnough = Number.isFinite(quiet)
            ? quiet >= QUIET_SECONDS
            : (recent.length >= limits.sleepingReadings &&
               recent.every(function (value) { return value < limits.sleepingCpu; }));

        if (quietEnough) {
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

    // The Brain forecasts a mood for the next 30 minutes. The Dashboard
    // lets that forecast win only while nothing is wrong right now.
    function withForecast(moodName, prediction) {
        const forecast = String(prediction || "").trim();
        const allowed = ["Hungry", "Tired", "Worried"];

        if (moodName === "Happy" && allowed.includes(forecast)) {
            return forecast;
        }

        return moodName;
    }

    return { decide: decide, withForecast: withForecast };
})();

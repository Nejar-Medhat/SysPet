// Achievements (bonus): every badge comes from real files.
// The history decides most, the guard report and prediction decide two, and the last needs all.
const fs = require("fs");

const LIMITS = { readings: 100, reportMinutes: 60, activeMinutes: 1440, busyCpu: 80, zombies: 3, feverFreeMinutes: 1440 };

function readHistory(logPath) {
  const summary = { readings: 0, first: null, last: null, busy: false, fever: false };

  if (!fs.existsSync(logPath)) {
    return summary;
  }

  const lines = fs.readFileSync(logPath, "utf8").trim().split(/\r?\n/);

  if (lines.length < 2) {
    return summary;
  }

  const index = {};
  lines[0].split(",").forEach(function (header, position) {
    index[header.trim()] = position;
  });

  lines.slice(1).forEach(function (line) {
    const values = line.split(",");
    const time = Date.parse((values[index.Timestamp] || "").trim().replace(" ", "T"));

    if (isNaN(time)) {
      return;
    }

    summary.readings += 1;
    summary.first = summary.first === null || time < summary.first ? time : summary.first;
    summary.last = summary.last === null || time > summary.last ? time : summary.last;

    if (Number(values[index.Zombie_Count]) >= LIMITS.zombies) {
      summary.fever = true;
    }

    if (Number(values[index.CPU]) >= LIMITS.busyCpu || Number(values[index.Zombie_Count]) > LIMITS.zombies) {
      summary.busy = true;
    }
  });

  return summary;
}

function fileHasContent(filePath) {
  try {
    return fs.statSync(filePath).size > 0;
  } catch (error) {
    return false;
  }
}

function readAchievements(paths) {
  const history = readHistory(paths.log);
  const minutes = history.first === null ? 0 : Math.round((history.last - history.first) / 60000);
  const guardRan = fileHasContent(paths.guardReport);
  const predicted = fileHasContent(paths.prediction);

  const badges = [
    { id: "first-launch", unlocked: history.readings > 0, detail: history.readings > 0 ? "SysPet is running: " + history.readings + " readings recorded." : "No readings yet." },
    { id: "system-watcher", unlocked: history.readings >= LIMITS.readings, detail: history.readings + " readings watched, " + LIMITS.readings + " needed." },
    { id: "guardian", unlocked: guardRan, detail: guardRan ? "A guard report exists: the security checks ran." : "No guard report yet." },
    { id: "future-thinker", unlocked: predicted, detail: predicted ? "The brain has written a health prediction." : "No prediction yet." },
    { id: "pet-companion", unlocked: history.busy, detail: history.busy ? "Fatosa reacted to a real problem at least once." : "Fatosa has not seen a problem yet." },
    { id: "report-master", unlocked: minutes >= LIMITS.reportMinutes, detail: minutes >= LIMITS.reportMinutes ? "The history covers " + minutes + " minutes." : minutes + " of " + LIMITS.reportMinutes + " minutes so far." },
    { id: "always-active", unlocked: minutes >= LIMITS.activeMinutes, detail: minutes >= LIMITS.activeMinutes ? "Collecting for " + Math.round(minutes / 1440) + " days." : minutes + " of " + LIMITS.activeMinutes + " minutes so far." },
    { id: "fever-free", unlocked: minutes >= LIMITS.feverFreeMinutes && !history.fever, detail: history.fever ? "A fever was recorded in this history." : minutes >= LIMITS.feverFreeMinutes ? "A full day with no zombie fever." : minutes + " of " + LIMITS.feverFreeMinutes + " fever-free minutes." },
    { id: "syspet-expert", unlocked: false, detail: "Needs every other badge." }
  ];

  const expert = badges[badges.length - 1];
  expert.unlocked = badges.slice(0, badges.length - 1).every(function (badge) {
    return badge.unlocked;
  });

  if (expert.unlocked) {
    expert.detail = "All " + (badges.length - 1) + " other badges unlocked.";
  }

  return {
    status: "available",
    badges: badges,
    unlockedCount: badges.filter(function (badge) { return badge.unlocked; }).length,
    total: badges.length
  };
}

module.exports = { readAchievements: readAchievements };

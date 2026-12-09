// Pet memory (bonus): the worst day of the week.
// This file stands alone: it takes the history file path and returns the worst day.
const fs = require("fs");

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function readWeekdayMemory(logPath) {
  if (!fs.existsSync(logPath)) {
    return null;
  }

  // 1) Read the history file and split it into lines.
  const lines = fs.readFileSync(logPath, "utf8").trim().split(/\r?\n/);

  if (lines.length < 2) {
    return null;
  }

  // 2) Map each column name to its position, so we read CPU and RAM by name.
  const index = {};
  lines[0].split(",").forEach(function (header, position) {
    index[header.trim()] = position;
  });

  // 3) One bucket per weekday, holding the CPU total, RAM total and reading count.
  const days = WEEKDAYS.map(function (name) {
    return { day: name, cpuTotal: 0, ramTotal: 0, readings: 0 };
  });

  // 4) Add every reading to the bucket of its weekday.
  lines.slice(1).forEach(function (line) {
    const values = line.split(",");
    const time = Date.parse((values[index.Timestamp] || "").trim().replace(" ", "T"));
    const cpu = Number(values[index.CPU]);

    if (isNaN(time) || isNaN(cpu)) {
      return;
    }

    const ram = Number(values[index.RAM]);
    const bucket = days[new Date(time).getDay()];

    bucket.cpuTotal += cpu;
    bucket.ramTotal += isNaN(ram) ? 0 : ram;
    bucket.readings += 1;
  });

  // 5) Average each weekday, then sort so the heaviest CPU day comes first.
  const scored = days
    .filter(function (day) {
      return day.readings > 0;
    })
    .map(function (day) {
      return {
        day: day.day,
        readings: day.readings,
        averageCpu: Number((day.cpuTotal / day.readings).toFixed(2)),
        averageRam: Number((day.ramTotal / day.readings).toFixed(2))
      };
    })
    .sort(function (a, b) {
      return b.averageCpu - a.averageCpu || b.averageRam - a.averageRam;
    });

  if (scored.length === 0) {
    return null;
  }

  // 6) The first one is the worst day; keep the runner-up for the page.
  return {
    status: "available",
    worstDay: scored[0],
    nextWorst: scored[1] || null,
    daysCovered: scored.length,
    sampleCount: scored.reduce(function (total, day) {
      return total + day.readings;
    }, 0),
    days: scored
  };
}

module.exports = { readWeekdayMemory: readWeekdayMemory };

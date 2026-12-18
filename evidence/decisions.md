# Decisions

For each main part of the project: the options I had, the one I picked, and why.

## A. Log format: CSV with a header row

**Options.** A pipe-separated line, CSV with a header row, or JSON Lines (one
object per reading).

**Choice.** CSV with a header row, one reading roughly every 5 seconds.

**Why.** I have to open this history in front of the TA and point at a number, so
a header row that names every column is worth more than the few bytes it costs. A
pipe-separated line is shorter to type, but then the meaning of each column lives
only in my head. JSON Lines would suit the Brain best, but every field here is one
plain number, so the braces and quotes buy nothing and make the file harder to
read by eye.

## B. Thresholds: one shared file, not one per script

**Options.** Type a number into each script, read them from the web page, or put
them in one file that everything sources.

**Choice.** One file, `config/thresholds.env`, sourced by the collector, the Brain
and the dashboard.

**Why.** In the first version the numbers were typed into more than one script and
could drift apart, and then the Senses and the face disagree about the same
machine with no way to explain it. Now there is one place to change a number and
all three parts follow it.

**Where the numbers came from.** I watched `collector/system.log` on my own VM
before choosing them. Disk sits at 58% after the install, so 85% leaves real room
before it hurts. RAM sits around 62% with the browser open, so 80% is genuinely
tight. CPU over 50% only happens when something is actually working. Three zombies
is already abnormal on a clean VM. Sleeping means the collector log shows under
15% CPU for the last three minutes, measured on the server so a page reload
cannot reset it.

**Hysteresis.** One reading over the line is noise, so a metric has to stay over
its threshold for 3 readings before it alerts, and fall 5 points below it before
the alert clears. Without it the alerts flapped: my own log has `CPU High` and
`CPU Back to Normal` 5 seconds apart, on the same machine, at 55.78% and 47.37%.

## C. Personality: Fatosa, an original robot red panda

**Options.** A generic pet with the seven faces from the brief, a known cartoon
character, or a creature I designed myself.

**Choice.** Fatosa, an original robot red panda: orange fur, a striped tail, cyan
glowing headphones and a dark navy tech suit.

**Why.** The brief gives zero for a copied creature, and a known character would
also mean the faces are someone else's drawings. Drawing all seven moods as the
same robot red panda let me keep one silhouette and one pair of headphones and
change only the eyes and mouth, so it still reads as one creature in every mood.

## D. Extra metric: zombie processes

**Options.** CPU temperature, open files, logged-in users, USB devices, or zombie
processes.

**Choice.** Zombie process count.

**Why.** The project runs in a VMware virtual machine, and a VM has no real
temperature sensor, so a temperature mood would be reading a number the host made
up. Zombies are the closest honest substitute: they are a real sign something is
wrong, they are cheap to count from `/proc`, and a clean VM sits at zero, so any
movement means something. It also gave Fatosa a mood driven by a completely
different kind of metric than CPU or disk.

## E. Report style: averages, peaks and one chart

**Options.** A plain table of numbers, a dump of raw log lines, or averages and
peaks with a chart.

**Choice.** An HTML page over the last hour with CPU, RAM and disk averages, the
maximum of each, a chart of the readings, the recent alerts and the Brain's
predictions.

**Why.** A raw list of hundreds of readings proves nothing in a discussion, and a
single average hides exactly the spike I want to show. Averages plus the maximum
let me say "it sat at 12% and peaked at 99" in one line, and the chart makes the
shape of the hour obvious at a glance.

## F. Prediction: a moving average, not a fixed rule

**Options.** A fixed rule ("if CPU is over 50 now it will be over 50"), a straight
trend line fitted to the last N readings, or a moving average compared against
each threshold.

**Choice.** A moving average of the recent readings, compared with each threshold,
with the reason printed next to the prediction.

**Why.** A fixed rule is not a prediction at all: my first version did that and it
reported the present instead of the next 30 minutes. A straight trend line on
5-second readings is far too jumpy, because one busy second tilts the whole line.
A moving average smooths that noise while still rising when the machine really is
getting busier, and it is simple enough that I can explain every line of it.

## G. Guard dog: checks that look at different sources

**Options.** Failed logins, new listening ports, unknown high-CPU processes, and
changed files checked with sha256sum.

**Choice.** All four, each one writing an event the pet can show as Scared.

**Why.** One check alone is easy to break and proves little. Each of these reads a
different source: the auth log, `ss -tuln`, `ps aux`, and a checksum file. I also
had to narrow the failed-login check after it matched my own sudo typo, which is
bug story 1 in `evidence/bug-stories.md`.

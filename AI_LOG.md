# AI Log

SysPet is a university project built by four people. This file records how the
work was divided, where AI tools were used, and where they were not, so the work
can be judged honestly.

## Short version

SysPet was designed by the team named in the README, and the work was divided as the table below shows. AI tools were used as a coding assistant throughout: explaining error messages, suggesting fixes, and drafting parts of the JavaScript, the CSS and the server routes. Nothing was committed without being applied by hand, tested on the VM, and understood by the member who owns that part.

## Who built what

This matches the Part Ownership table in the README.

| Part | Folder | Owner |
| --- | --- | --- |
| The senses (collect and log) | `collector/` | Youssef Mahmoud |
| The brain (predict) | `brain/` | Ahmed Hisham |
| The face and skeleton (web page, Docker, Git, README) | `web/`, `docker-compose.yml`, `README.md` | Nejar Medhat |
| The guard dog (protect) | `guard/` | Nada Khaled |

The seven ASCII faces were drawn by the members credited in
`faces/ascii-faces.txt`.

## Where AI was used

Each row records what was asked, what was kept and what the team changed. Most rows are debugging questions; the last one is code the AI suggested, which the team applied, tested and committed.

| When | What was asked | What was kept | What was changed |
| --- | --- | --- | --- |
| Final week | Why do the network columns stay empty in system.log? | First read as the VM's adapter being down; the real cause was the interface picker taking the first name in /sys/class/net, which can be a file or a Docker bridge instead of the real card | Rewrote the picker to take the interface with the most traffic, so it lands on ens33 instead of docker0 or a bridge |
| Final week | Why does the brain keep reporting an old reading after the script was edited? | The explanation: the running process was still executing the previous version | The container is restarted after an edit |
| Final week | Why does the security flag stay on after a mistyped sudo password? | The diagnosis: the login check was matching the user's own sudo mistake | The pattern was narrowed to real `sshd` failures |
| Final week | Why does the pet never show its feverish mood? | The trace: the text came from `moodDetails`, not from `determineMood` | The feverish wording was corrected to describe zombies |
| Final week | Review of the alert path after the threshold checks moved out of the browser | Confirmation that the alert keys are raised and cleared correctly | Nothing |
| Final week | Rebuilding the look of the nine dashboard pages | Suggested markup, CSS and page JavaScript | Applied by hand to each page, checked in the browser, committed in 6009f58 |
| Final week | Python is not allowed by the brief and the guard service was written in Python | The plan for the same socket protocol in Bash with socat and jq | Rewritten in Bash, the Python file removed, the image rebuilt, and a scan checked end to end |
| Final week | How can the Senses show a desktop notification when a threshold is crossed? | notify-send needs the desktop session bus, and a container is blocked from it by AppArmor | notify-send is called inside log_alert, the session bus is mounted into the collector, and apparmor:unconfined is set for that one service and explained in the README |
| Final week | The Mood Lab always opened on Happy instead of the mood the system was really in | The recorded mood history is stale, because it is only written while the Dashboard page is open; the live mood is computed in app.js from /api/metrics | The mood rule was moved out of app.js into web/mood-rule.js, which both pages now use, and the Mood Lab follows /api/metrics every five seconds until a mood is picked by hand |

## Per component

### collector/ - Fatosa's Senses
Written by Youssef Mahmoud. Samples /proc and /sys and appends one CSV row to
system.log. AI use: one debugging question, the empty network columns above.
The design and the code are hand-written.

### brain/ - Fatosa's Brain
Written by Ahmed Hisham. Reads the last 30 minutes of system.log, averages CPU,
RAM and disk, works out the trend, and writes prediction.json. AI use: one
debugging question, the stale reading above.

### faces/ - Fatosa's Face
Hand-written. Maps a mood to an ASCII face, drawn by the members credited in
`faces/ascii-faces.txt`. AI use: none.

### guard/ - Fatosa's Guard Dog
Written by Nada Khaled. Runs the port, login, high-CPU process and file-integrity checks and
writes a report. AI use: one debugging question, the sudo password above.

### web/ - Dashboard and server
Written by Nejar Medhat. Node server plus the browser dashboard, the mood
logic, the Brain Centre page and the alerts page. AI use: two debugging
questions and one review, the feverish mood, the alert path above, and the page layout and styling pass, and the shared mood rule above.

### docker-compose.yml and the Dockerfiles
Hand-written by Nejar Medhat. AI use: the guard service wiring and the read-only hardening below.

## What AI did not do

No architecture decisions, no design of the moods or the metrics, no ASCII art, no report text, and no commits. The team decided what the system does; AI helped with parts of how it is written, in the web interface and, in the final week, the guard service. The commit history is the record of the work.

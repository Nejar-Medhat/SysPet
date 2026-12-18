
# SysPet – Fatosa

## 1. Project Overview

SysPet is a Docker-based system monitoring project with an intelligent virtual pet named Fatosa.

Fatosa is an original robot red panda that reacts to the computer's health, system activity, predictions, and security events.

The project collects system metrics, analyzes historical data, predicts possible problems, and displays the results through a web dashboard.

## 2. Team Members

- Nejar Medhat
- Ahmed Hisham
- Nada Khaled
- Youssef Mahmoud

### Part Ownership

The work is split by task, not by major. Every member built all four parts
together, and each part has one owner who is responsible for it in the discussion.

| Part | Folder | Owner |
| --- | --- | --- |
| The senses (collect and log) | `collector/` | Youssef Mahmoud |
| The brain (predict) | `brain/` | Ahmed Hisham |
| The face and skeleton (web page, Docker, Git, README) | `web/`, `docker-compose.yml`, `README.md` | Nejar Medhat |
| The guard dog (protect) | `guard/` | Nada Khaled |

## 3. Project Architecture

SysPet consists of four main components:

### A. Collector (Senses)

- Collects CPU usage.
- Monitors RAM and swap usage.
- Monitors disk usage.
- Collects network received and transmitted bytes.
- Reads system load averages.
- Counts zombie processes.
- Saves collected readings in a CSV log file.

### B. Brain

- Analyzes historical system metrics.
- Uses Bash and AWK.
- Calculates averages and trends.
- Predicts possible system problems within the next 30 minutes.
- Generates a JSON prediction with an explanation.

### C. Web Interface (Face)

- Displays the Fatosa character using an editable SVG.
- Shows live system metrics.
- Displays Fatosa's moods.
- Provides monitoring and reports pages.
- Includes a Mood Lab for automatic and manual mood testing.
- Displays live system statistics, the current mood, and the last 60 minutes of CPU and RAM.

### D. Guard Dog (Security)

- Checks listening network ports.
- Reviews failed login attempts.
- Reviews high-CPU processes.
- Checks file integrity using SHA-256.
- Generates security reports.

## 4. Fatosa – The Seven Moods

Fatosa has seven moods:

| Mood | Meaning |
|---|---|
| Happy | System metrics are within normal thresholds. |
| Tired | CPU usage reaches the warning threshold. |
| Hungry | Disk usage reaches the warning threshold. |
| Feverish | Zombie process count reaches the selected threshold. |
| Scared | A security event is detected. |
| Worried | The Brain predicts a possible system problem. |
| Sleeping | CPU activity remains low for several minutes. |

The mood system uses real monitoring data in Live Mode.
Auto and Manual Test Modes are separate demonstration modes.

## 5. ASCII Art Faces

The seven ASCII faces are documented in:

`faces/ascii-faces.txt`

### Drawing Contributions

| Team Member | Faces |
|---|---|
| Nejar | Scared |
| Ahmed Hisham | Tired, Sleeping |
| Nada Khaled | Hungry, Feverish |
| Youssef Mahmoud | Happy, Worried |

## 6. System Architecture and Technologies

- Ubuntu Linux
- Bash
- AWK
- HTML
- CSS
- JavaScript
- Node.js 20
- Docker
- Docker Compose
- JSON and CSV

## 7. Docker Services

The project runs using four Docker Compose services:

| Service | Responsibility |
|---|---|
| collector | Collects system metrics. |
| brain | Analyzes metrics and predicts system conditions. |
| web | Runs the web dashboard and APIs. |
| guard | Runs the security checks on demand and writes the latest security report. |

Security configuration includes:

- Non-root container users.
- Read-only container root filesystems.
- Temporary writable `/tmp` directories.
- Read-only access to monitoring data where required.
- One documented exception: the collector runs with apparmor:unconfined so it can reach the desktop session bus and raise a notify-send alert. The other three services keep the default profile.

## 8. Installation and Running

### Requirements

- Ubuntu Linux
- Docker
- Docker Compose

### Start SysPet

Clone the repository:

```bash
git clone https://github.com/Nejar-Medhat/SysPet.git
cd SysPet
```

Build and start the services:

```bash
sudo docker compose up -d --build
```

Check the services:

```bash
sudo docker compose ps
```

Open the dashboard in a browser:

`http://localhost:3000`

### Stop SysPet

```bash
sudo docker compose down
```

## 9. API Endpoints

| Endpoint | Description |
|---|---|
| `/api/health` | Checks web server status. |
| `/api/metrics` | Returns the latest system metrics. |
| `/api/prediction` | Returns the Brain prediction. |
| `/api/report` | Generates the system report. |
| `/api/security` | Returns the latest security report. |
| `/api/security/scan` | Runs a security scan. |
| `/api/alerts` | Reads and manages alerts. |
| `/alerts.log` | Blocked on purpose (403). The alerts are served by `/api/alerts`. |
| `/api/memory` | Worst weekday by average CPU. |
| `/api/achievements` | Badge state, from the log, the guard report and the prediction. |
| `/api/mood-history` | Last 12 hours of moods (GET), records one (POST). |
| `/api/collector-tail` | The last five rows of `collector/system.log`. |
| `/api/thresholds` | The numbers in `config/thresholds.env`. |
| `/api/faces` | The seven ASCII faces. |

## 10. Monitoring and Reports

The Collector stores system readings in:

`collector/system.log`

The log contains:

- Timestamp
- CPU usage
- RAM usage
- Disk usage
- Network RX and TX bytes
- Load averages
- Zombie process count
- Swap usage percentage

The Brain stores its latest prediction in:

`brain/prediction.json`

The Web Interface provides monitoring and report pages.

## 11. Bonus Features

These are implemented and can be shown in the discussion:

- Achievements page (`web/achievements.html`). Every badge is unlocked from real data by `GET /api/achievements`.
- Settings page with alert toggles. The toggles are saved, but no browser notification is sent yet.
- Desktop notifications: when a threshold alert is raised, the Senses also show a notify-send notification on the desktop (collector/collector.sh, log_alert), not only a line in alerts.log.
- System statistics and an HTML report over the recorded history.
- A Mood Lab for testing each of the seven moods by hand, without waiting for a real event.
- Sleeping: the face detects a quiet CPU from the last 18 dashboard readings. The dashboard polls every 10 seconds by default (5 if you change it in Settings), so that is about 3 minutes of quiet, and the count starts again whenever the page is reloaded.

## 12. Temperature Monitoring Limitation

The project runs inside a virtual machine where CPU temperature sensors are not available.

Therefore, zombie process count is used as an additional VM-specific monitoring metric instead of reporting unavailable temperature readings.

## 13. Project Repository

GitHub:

https://github.com/Nejar-Medhat/SysPet

## Security scan

The Guard Dog runs as the `guard` service in `docker-compose.yml`, because it
reads the host's own security state. The web container reaches it through a
socket in `guard/socket/`, which `docker-compose.yml` mounts at
`/run/syspet-guard`.

It starts with the rest of the stack:

    docker compose up -d

If the Scan button answers 503 and Fatosa cannot become Scared, the guard
service is not running; `docker compose logs guard` shows why.

If you edit `DESIGN.md`, refresh the integrity baseline, otherwise the next
scan reports the file as changed and Fatosa stays Scared:

    sha256sum DESIGN.md > guard/baseline/design.sha256

If you only want the report in the terminal, `bash guard/guard.sh` runs the
same checks once.

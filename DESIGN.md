
# SysPet - Design Document

## 1. Project Identity
Project Name: SysPet
Pet Name: Fatosa
Pet Type: Original Robot Red Panda

## 2. Pet Personality
Fatosa is a friendly and intelligent robot pet.
She communicates with short messages about the computer's health.
Her reactions change according to system activity and security events.

## 3. Pet Appearance
- Orange red panda fur.
- Striped tail.
- Cyan glowing headphones.
- Dark navy tech suit.
- Glowing cyan paw emblem.
- Seven different facial expressions.

## 4. System Architecture
SysPet consists of four main parts:
- Collector (Senses)
- Brain
- Web Interface (Face)
- Guard Dog (Security)

The system will use Docker Compose to run its services.

## 5. Log Format
Format: CSV (Comma-Separated Values).

Each reading contains:
- Timestamp
- CPU usage percentage
- RAM usage percentage
- Disk usage percentage
- Network received bytes
- Network sent bytes
- Load average (1, 5, and 15 minutes)
- Zombie processes count

The collector writes one reading approximately every 5 seconds.

## 6. Extra Metric
Selected Metric: Zombie Processes Count.

This metric counts the number of zombie processes currently running on the Ubuntu system.

It is used as an extra system metric because the project runs inside a virtual machine.


## 7. Mood System

Fatosa has seven moods:

1. Happy:
   All monitored metrics are below their warning thresholds.

2. Tired:
   CPU usage reaches 50% or higher.

3. Hungry:
   Disk usage reaches 85% or higher.

4. Feverish:
   The extra metric (Zombie Processes Count) reaches 3 or higher.
   This is used as a VM-specific substitute for CPU temperature.

5. Scared:
   The Guard Dog detects a security event.

6. Worried:
   The Brain predicts a possible system problem within the next 30 minutes.

7. Sleeping:
   CPU activity remains low for several minutes.

Additional Monitoring Threshold:
- RAM usage warning: 80%.

Threshold Design:
- Thresholds are initial values selected using our collected VM measurements.
- They may be adjusted after further testing.
- Fatosa uses hysteresis to avoid rapid mood changes.
- A metric must stay over its threshold for 3 readings before it raises an alert,
  and must fall 5 points below the threshold before the alert clears.
- Both numbers live in config/thresholds.env (HYSTERESIS_SAMPLES, HYSTERESIS_MARGIN).

Mood changes are based on real monitoring data in Live Mode.
Auto and Manual Test Modes are separate demonstration modes.

## 8. Interface Design
- Dark navy background.
- Neon cyan, blue, and purple accents.
- Left sidebar navigation.
- Animated SVG Fatosa.
- Separate pages for each main feature.
- Live Monitoring and Auto/Manual Test Modes.

## 9. Report Design
The HTML report will include:
- CPU, RAM, and Disk averages.
- Maximum usage values.
- Charts.
- Recent alerts.
- Brain predictions.

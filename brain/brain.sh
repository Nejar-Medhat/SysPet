#!/bin/bash

# ==========================================
# SysPet - Fatosa's Brain
# 30-Minute Historical Trend Analysis
# ==========================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ -f "/data/system.log" ]; then
    LOG_FILE="/data/system.log"
else
    LOG_FILE="$SCRIPT_DIR/../collector/system.log"
fi

OUTPUT_FILE="$SCRIPT_DIR/prediction.json"

CPU_THRESHOLD=50
RAM_THRESHOLD=80
DISK_THRESHOLD=85

WINDOW_SECONDS=1800
MIN_READINGS=3
MAX_DATA_AGE=60
START_TOLERANCE=15

echo "======================================"
echo "       Fatosa's Brain"
echo "======================================"
echo "Analyzing the last 30 minutes."
echo "Automatic analysis every 15 seconds."
echo "======================================"

while true; do

    echo ""
    echo "Analyzing system history..."

    if [ ! -f "$LOG_FILE" ]; then
        echo "Error: System log file not found."
        sleep 15
        continue
    fi

    NOW=$(date +%s)
    WINDOW_START=$((NOW - WINDOW_SECONDS))

    RESULT=$(awk -F',' \
        -v now="$NOW" \
        -v cutoff="$WINDOW_START" \
        -v min_readings="$MIN_READINGS" \
        -v max_age="$MAX_DATA_AGE" \
        -v tolerance="$START_TOLERANCE" '
    NR > 1 && NF >= 10 {

        split($1, datetime, " ")
        split(datetime[1], date_parts, "-")
        split(datetime[2], time_parts, ":")

        if (length(date_parts) != 3 || length(time_parts) != 3)
            next

        date_string = sprintf("%04d %02d %02d %02d %02d %02d", date_parts[1], date_parts[2], date_parts[3], time_parts[1], time_parts[2], time_parts[3])
        timestamp = mktime(date_string)

        if (timestamp < cutoff || timestamp > now)
            next

        if ($2 !~ /^[0-9]+([.][0-9]+)?$/ ||
            $3 !~ /^[0-9]+([.][0-9]+)?$/ ||
            $4 !~ /^[0-9]+([.][0-9]+)?$/)
            next

        cpu[++count] = $2 + 0
        ram[count] = $3 + 0
        disk[count] = $4 + 0

        cpu_sum += $2
        ram_sum += $3
        disk_sum += $4

        if (count == 1 || timestamp < first_timestamp) {
            first_timestamp = timestamp
            first_cpu = $2
            first_ram = $3
        }

        if (count == 1 || timestamp > last_timestamp) {
            last_timestamp = timestamp
            last_cpu = $2
            last_ram = $3
        }
    }

    END {
        if (count < min_readings ||
            now - last_timestamp > max_age) {
            print "NOT_ENOUGH_DATA"
            exit
        }

        printf "%.2f %.2f %.2f %.2f %.2f %d %.2f\n", \
            cpu_sum / count, \
            ram_sum / count, \
            disk_sum / count, \
            last_cpu - first_cpu, \
            last_ram - first_ram, \
            count, \
            (last_timestamp - first_timestamp) / 60
    }' "$LOG_FILE")

    if [ -z "$RESULT" ]; then
        echo "ERROR: Brain analysis returned an empty result."
        echo "Prediction was not updated."
        sleep 15
        continue
    fi

    if [ "$RESULT" = "NOT_ENOUGH_DATA" ]; then
        echo "Not enough recent data for analysis."
        echo "Waiting for more collector readings..."
        sleep 15
        continue
    fi

    if ! [[ "$RESULT" =~ ^[0-9.]+[[:space:]]+[0-9.]+[[:space:]]+[0-9.]+[[:space:]]+-?[0-9.]+[[:space:]]+-?[0-9.]+[[:space:]]+[0-9]+[[:space:]]+[0-9.]+$ ]]; then
        echo "ERROR: Invalid analysis result: $RESULT"
        echo "Prediction was not updated."
        sleep 15
        continue
    fi

    read CPU_AVG RAM_AVG DISK_AVG CPU_CHANGE RAM_CHANGE READING_COUNT ANALYSIS_WINDOW_MINUTES <<< "$RESULT"

    echo "Historical Readings: $READING_COUNT"
    echo "CPU Average: $CPU_AVG%"
    echo "RAM Average: $RAM_AVG%"
    echo "Disk Average: $DISK_AVG%"
    echo "CPU Trend: $CPU_CHANGE"
    echo "RAM Trend: $RAM_CHANGE"

    PREDICTION="Stable"
    REASON="System metrics are currently within warning thresholds."

    if awk -v disk="$DISK_AVG" -v threshold="$DISK_THRESHOLD" \
       'BEGIN {exit !(disk >= threshold)}'; then

        PREDICTION="Hungry"
        REASON="Disk usage reached or exceeded 85%."

    elif awk -v cpu="$CPU_AVG" -v threshold="$CPU_THRESHOLD" \
       'BEGIN {exit !(cpu >= threshold)}'; then

        PREDICTION="Tired"
        REASON="CPU average reached or exceeded 50%."

    elif awk -v ram="$RAM_AVG" -v threshold="$RAM_THRESHOLD" \
       'BEGIN {exit !(ram >= threshold)}'; then

        PREDICTION="Worried"
        REASON="RAM average reached or exceeded 80%."

    elif awk -v cpu="$CPU_AVG" -v change="$CPU_CHANGE" \
       'BEGIN {exit !(cpu >= 40 && change > 0)}'; then

        PREDICTION="Worried"
        REASON="CPU usage is rising and approaching its warning threshold."
    fi

    TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')

    TEMP_FILE="$OUTPUT_FILE.tmp"

    {
        printf '{\n'
        printf '  "prediction": "%s",\n' "$PREDICTION"
        printf '  "reason": "%s",\n' "$REASON"
        printf '  "cpu_average": %s,\n' "$CPU_AVG"
        printf '  "ram_average": %s,\n' "$RAM_AVG"
        printf '  "disk_average": %s,\n' "$DISK_AVG"
        printf '  "cpu_trend": %s,\n' "$CPU_CHANGE"
        printf '  "ram_trend": %s,\n' "$RAM_CHANGE"
        printf '  "timestamp": "%s",\n' "$TIMESTAMP"
        printf '  "analysis_window_minutes": %s,\n' "$ANALYSIS_WINDOW_MINUTES"
        printf '  "prediction_horizon_minutes": 30,\n'
        printf '  "window_minutes": 30\n'
        printf '}\n'
    } > "$TEMP_FILE"

    mv -f "$TEMP_FILE" "$OUTPUT_FILE"

    echo "--------------------------------------"
    echo "Fatosa's Prediction: $PREDICTION"
    echo "Reason: $REASON"
    echo "Historical Analysis Window: $ANALYSIS_WINDOW_MINUTES minutes"
    echo "Prediction Horizon: 30 minutes"
    echo "Saved prediction to: $OUTPUT_FILE"
    echo "Next analysis in 15 seconds."
    echo "======================================"

    sleep 15

done

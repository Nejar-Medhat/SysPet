
#!/bin/bash

# ==========================================
# SysPet - Fatosa's Senses
# Host System Monitor - Docker Version
# ==========================================

LOG_FILE="$(dirname "$0")/system.log"
HOST_PROC="/host/proc"
HOST_SYS="/host/sys"
HOST_ROOT="/host/project"

# The interface name is different on every machine (ens33, enp0s3, eth0,
# wlan0...). Pick the first real one instead of hardcoding it, and say which.
if [ -z "$NETWORK_INTERFACE" ]; then
    for syspet_dir in "$HOST_SYS"/class/net/*; do
        syspet_name=${syspet_dir##*/}
        syspet_bytes=$(cat "$syspet_dir/statistics/rx_bytes" 2>/dev/null)
        if [ -z "$syspet_bytes" ]; then continue; fi
        if [ "$syspet_name" = "lo" ]; then continue; fi
        if [ "$syspet_bytes" -gt "${syspet_best:-0}" ]; then
            syspet_best=$syspet_bytes
            NETWORK_INTERFACE=$syspet_name
        fi
    done
fi
[ -n "$NETWORK_INTERFACE" ] || NETWORK_INTERFACE="lo"
echo "Senses: watching network interface $NETWORK_INTERFACE"

# Thresholds. The Senses watch these themselves, so an alert does not need
# a browser open to be raised.
# Thresholds come from config/thresholds.env so every component reads one file.
THRESHOLDS_FILE="${THRESHOLDS_FILE:-/config/thresholds.env}"
if [ -f "$THRESHOLDS_FILE" ]; then
    . "$THRESHOLDS_FILE"
fi

CPU_THRESHOLD=${CPU_THRESHOLD:-50}
RAM_THRESHOLD=${RAM_THRESHOLD:-80}
DISK_THRESHOLD=${DISK_THRESHOLD:-85}
ZOMBIE_THRESHOLD=${ZOMBIE_THRESHOLD:-3}
HYSTERESIS_SAMPLES=${HYSTERESIS_SAMPLES:-3}
HYSTERESIS_MARGIN=${HYSTERESIS_MARGIN:-5}
ALERTS_FILE="$(dirname "$0")/alerts.log"

declare -A HIGH_STATE
declare -A HIGH_COUNT

log_alert() {
    printf '{"timestamp":"%s","type":"system","title":"%s","message":"%s","key":"%s"}\n' \
        "$(date -u '+%Y-%m-%dT%H:%M:%S.000Z')" "$2" "$3" "$1" >> "$ALERTS_FILE"

    # The same alert as a desktop notification, when one can be delivered.
    if command -v notify-send >/dev/null 2>&1; then
        timeout 5 notify-send -a "SysPet" "$2" "$3" >/dev/null 2>&1 || true
    fi
}

check_threshold() {
    local key="$1" label="$2" value="$3" threshold="$4" unit="${5:-%}"
    local clear_at count

    # Hysteresis: a metric has to stay over its threshold for a few readings
    # before it counts as high, and has to fall a margin below it before it
    # counts as recovered, so the alert does not flap on every wobble.
    clear_at=$(awk -v t="$threshold" -v m="$HYSTERESIS_MARGIN" \
        'BEGIN { v = t - m; if (v < 0) v = 0; printf "%.2f", v }')

    if awk -v v="$value" -v t="$threshold" 'BEGIN { exit !(v >= t) }'; then
        count=$(( ${HIGH_COUNT[$key]:-0} + 1 ))
        HIGH_COUNT[$key]=$count
        if [ "$count" -ge "$HYSTERESIS_SAMPLES" ] && [ "${HIGH_STATE[$key]:-0}" = "0" ]; then
            HIGH_STATE[$key]=1
            log_alert "$key" "$label High" "$label reached ${value}${unit}, over the threshold of ${threshold}${unit}."
        fi
    else
        HIGH_COUNT[$key]=0
        if [ "${HIGH_STATE[$key]:-0}" = "1" ] &&
           awk -v v="$value" -v c="$clear_at" 'BEGIN { exit !(v < c) }'; then
            HIGH_STATE[$key]=0
            log_alert "$key-recovered" "$label Back to Normal" "$label is back to ${value}${unit}."
        fi
    fi
}

# CPU Usage
get_cpu_usage() {
    read -r cpu user nice system idle iowait irq softirq steal rest < "$HOST_PROC/stat"

    IDLE1=$((idle + iowait))
    TOTAL1=$((user + nice + system + idle + iowait + irq + softirq + steal))

    sleep 1

    read -r cpu user nice system idle iowait irq softirq steal rest < "$HOST_PROC/stat"

    IDLE2=$((idle + iowait))
    TOTAL2=$((user + nice + system + idle + iowait + irq + softirq + steal))

    TOTAL_DIFF=$((TOTAL2 - TOTAL1))
    IDLE_DIFF=$((IDLE2 - IDLE1))

    if [ "$TOTAL_DIFF" -gt 0 ]; then
        awk -v total="$TOTAL_DIFF" -v idle="$IDLE_DIFF" \
            'BEGIN {printf "%.2f", (1 - idle/total) * 100}'
    else
        echo "0.00"
    fi
}

# RAM Usage
get_ram_usage() {
    awk '
        /^MemTotal:/ {total=$2}
        /^MemAvailable:/ {available=$2}
        END {
            if (total > 0)
                printf "%.2f", ((total-available)/total)*100
            else
                print "0.00"
        }
    ' "$HOST_PROC/meminfo"
}

# Swap Usage
get_swap_usage() {
    awk '
        /^SwapTotal:/ {total=$2}
        /^SwapFree:/ {free=$2}
        END {
            if (total > 0)
                printf "%.2f", ((total-free)/total)*100
            else
                print "0.00"
        }
    ' "$HOST_PROC/meminfo"
}

# Disk Usage
get_disk_usage() {
    df "$HOST_ROOT" | awk 'NR==2 {
        gsub("%","",$5)
        print $5
    }'
}

# Network Received
get_network_rx() {
    cat "$HOST_SYS/class/net/$NETWORK_INTERFACE/statistics/rx_bytes"
}

# Network Sent
get_network_tx() {
    cat "$HOST_SYS/class/net/$NETWORK_INTERFACE/statistics/tx_bytes"
}

# Load Average
get_load_average() {
    awk '{print $1 "," $2 "," $3}' "$HOST_PROC/loadavg"
}

# Zombie Processes Count
get_zombie_count() {
    ps -eo stat | awk '$1 ~ /^Z/ {count++} END {print count+0}'
}

# Start Collector
echo "================================"
echo "       SysPet - Fatosa"
echo "       Host System Monitor"
echo "================================"
echo "Starting Fatosa's Senses..."
echo "Network Interface: $NETWORK_INTERFACE"
echo "Extra Metric: Zombie Processes"
echo "Log file: $LOG_FILE"
echo "Press CTRL+C to stop."
echo

# Create CSV header
if [ ! -f "$LOG_FILE" ]; then
    echo "Timestamp,CPU,RAM,Disk,Network_RX_Bytes,Network_TX_Bytes,Load_1min,Load_5min,Load_15min,Zombie_Count,Swap_Used_Percent" > "$LOG_FILE"
fi

# Main Monitoring Loop
while true
do
    CPU_USAGE=$(get_cpu_usage)
    RAM_USAGE=$(get_ram_usage)
    SWAP_USAGE=$(get_swap_usage)
    DISK_USAGE=$(get_disk_usage)

    NETWORK_RX=$(get_network_rx)
    NETWORK_TX=$(get_network_tx)

    LOAD_VALUES=$(get_load_average)

    LOAD_1=$(echo "$LOAD_VALUES" | cut -d',' -f1)
    LOAD_5=$(echo "$LOAD_VALUES" | cut -d',' -f2)
    LOAD_15=$(echo "$LOAD_VALUES" | cut -d',' -f3)

    ZOMBIE_COUNT=$(get_zombie_count)

    check_threshold "system-cpu" "CPU" "$CPU_USAGE" "$CPU_THRESHOLD"
    check_threshold "system-ram" "RAM" "$RAM_USAGE" "$RAM_THRESHOLD"
    check_threshold "system-disk" "Disk" "$DISK_USAGE" "$DISK_THRESHOLD"
    check_threshold "system-zombies" "Zombie Processes" "$ZOMBIE_COUNT" "$ZOMBIE_THRESHOLD" ""

    TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')

    echo "================================"
    echo "Time: $TIMESTAMP"
    echo "CPU: $CPU_USAGE%"
    echo "RAM: $RAM_USAGE%"
    echo "Swap Used: $SWAP_USAGE%"
    echo "Disk: $DISK_USAGE%"
    echo "Network Received: $NETWORK_RX Bytes"
    echo "Network Sent: $NETWORK_TX Bytes"
    echo "Load Average: $LOAD_1, $LOAD_5, $LOAD_15"
    echo "Zombie Processes: $ZOMBIE_COUNT"

    echo "$TIMESTAMP,$CPU_USAGE,$RAM_USAGE,$DISK_USAGE,$NETWORK_RX,$NETWORK_TX,$LOAD_1,$LOAD_5,$LOAD_15,$ZOMBIE_COUNT,$SWAP_USAGE" >> "$LOG_FILE"

    sleep "${COLLECT_INTERVAL:-4}"
done

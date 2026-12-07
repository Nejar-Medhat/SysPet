
#!/bin/bash

# ==========================================
# SysPet - Fatosa's Senses
# Host System Monitor - Docker Version
# ==========================================

LOG_FILE="$(dirname "$0")/system.log"
HOST_PROC="/host/proc"
HOST_SYS="/host/sys"
HOST_ROOT="/host/project"

# Use NETWORK_INTERFACE from the environment if it is set, otherwise take the
# interface that carries the host default route.
if [ -z "$NETWORK_INTERFACE" ]; then
    NETWORK_INTERFACE=$(awk 'NR > 1 && $2 == "00000000" { print $1; exit }' "$HOST_PROC/net/route" 2>/dev/null)
fi
if [ -z "$NETWORK_INTERFACE" ]; then
    NETWORK_INTERFACE=$(ls "$HOST_SYS/class/net" 2>/dev/null | grep -v '^lo$' | head -n 1)
fi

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

    sleep 4
done

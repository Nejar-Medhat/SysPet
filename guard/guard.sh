
#!/bin/bash

# ==========================================
# SysPet - Fatosa's Guard Dog
# Security Monitoring System
# ==========================================

BASE_DIR="$(dirname "$(dirname "$(realpath "$0")")")"
BASELINE_DIR="$BASE_DIR/guard/baseline"

echo "======================================"
echo "       Fatosa's Guard Dog"
echo "======================================"

# ------------------------------------------
# Check 1: Listening Ports
# ------------------------------------------

echo
echo "Security Check 1: Listening Ports"
echo "--------------------------------------"

if command -v ss >/dev/null 2>&1; then
    ss -tuln
else
    echo "Warning: ss command is not installed."
fi

# ------------------------------------------
# Check 2: Failed Login Attempts
# ------------------------------------------

echo
echo "Security Check 2: Failed Login Attempts"
echo "--------------------------------------"

AUTH_LOG="/var/log/auth.log"

if [ ! -f "$AUTH_LOG" ]; then
    echo "Warning: Authentication log not found."
elif [ ! -r "$AUTH_LOG" ]; then
    echo "Authentication log exists but permission is denied."
else
    # Only real sshd failures count. A mistyped sudo password writes
    # "authentication failure" to auth.log too, and that is not a login
    # attempt against the machine, so the pattern is narrowed to sshd.
    # Only today counts: a failure from last week is not an event happening
    # now, and it must not keep Fatosa scared forever.
    TODAY=$(date '+%b %e')
    FAILED_LOGINS=$(grep "^$TODAY " "$AUTH_LOG" | grep -iE "sshd.*(failed password|invalid user)" | tail -n 10)

    if [ -z "$FAILED_LOGINS" ]; then
        echo "No matching failed login records found."
    else
        echo "Recent failed login records (maximum 10):"
        echo "$FAILED_LOGINS"
    fi
fi

# ------------------------------------------
# Check 3: High CPU Process Review
# ------------------------------------------

echo
echo "Security Check 3: High CPU Process Review"
echo "--------------------------------------"

if command -v ps >/dev/null 2>&1; then
    echo "Top 5 processes by CPU usage:"
    ps -eo pid,comm,%cpu --sort=-%cpu | head -n 6
else
    echo "Warning: ps command is not available."
fi

# ------------------------------------------
# Check 4: File Integrity (SHA-256)
# ------------------------------------------

echo
echo "Security Check 4: File Integrity"
echo "--------------------------------------"

FILE="$BASE_DIR/DESIGN.md"
BASELINE="$BASELINE_DIR/design.sha256"

if ! command -v sha256sum >/dev/null 2>&1; then
    echo "Warning: sha256sum is not installed."

elif [ ! -f "$FILE" ]; then
    echo "Warning: DESIGN.md was not found."

elif [ ! -f "$BASELINE" ]; then
    echo "Warning: SHA-256 baseline was not found."

else
    CURRENT_HASH=$(sha256sum "$FILE" | awk '{print $1}')
    ORIGINAL_HASH=$(awk '{print $1}' "$BASELINE")

    echo "File: DESIGN.md"
    echo "Current SHA-256: $CURRENT_HASH"

    if [ "$CURRENT_HASH" = "$ORIGINAL_HASH" ]; then
        echo "Status: SAFE - File has not changed."
    else
        echo "Status: WARNING - File has changed!"
    fi
fi

echo
echo "======================================"
echo "       Security Checks Completed"
echo "======================================"

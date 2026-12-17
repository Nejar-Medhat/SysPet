#!/bin/bash
#
# SysPet Guard Service - one connection, one request, one line of JSON back.
#
# Started by guard_service.sh through socat, once per connection. It does what
# the previous request handler did: read one line, answer with one line, close.

# Byte semantics, so the length check counts bytes rather than characters.
export LC_ALL=C

set -u

HERE=$(dirname "$(realpath "$0")")
PROJECT_DIR=$(dirname "$HERE")

GUARD_SCRIPT="$PROJECT_DIR/guard/guard.sh"
REPORT_DIR="$PROJECT_DIR/guard/reports"
REPORT_FILE="$REPORT_DIR/latest-report.txt"
LOCK_FILE="$PROJECT_DIR/guard/socket/scan.lock"

# The scan itself is stopped after 60 seconds.
SCAN_TIMEOUT=60
# A client that connects and sends nothing must not hold a handler forever.
READ_TIMEOUT=10

reply_error() {
    jq -cn --arg error "$1" '{success: false, error: $error}'
}

run_scan() {
    # Non-blocking lock. flock releases it when this process exits (fd 9
    # closes), so a crash or a kill cannot leave the scan wedged for good.
    exec 9>"$LOCK_FILE" || { reply_error "Internal Guard Service error."; return; }

    if ! flock -n 9; then
        reply_error "A security scan is already running."
        return
    fi

    mkdir -p "$REPORT_DIR" 2>/dev/null

    tmp_out=$(mktemp "$REPORT_DIR/.security-report-out.XXXXXX") || { reply_error "Internal Guard Service error."; return; }
    tmp_err=$(mktemp "$REPORT_DIR/.security-report-err.XXXXXX") || { rm -f "$tmp_out"; reply_error "Internal Guard Service error."; return; }
    tmp_all=$(mktemp "$REPORT_DIR/.security-report.XXXXXX")     || { rm -f "$tmp_out" "$tmp_err"; reply_error "Internal Guard Service error."; return; }
    trap 'rm -f "$tmp_out" "$tmp_err" "$tmp_all"' EXIT

    # Run from the project root, so the scan behaves the same from any cwd.
    ( cd "$PROJECT_DIR" && timeout --signal=TERM --kill-after=5 "$SCAN_TIMEOUT" /bin/bash "$GUARD_SCRIPT" ) >"$tmp_out" 2>"$tmp_err"
    exit_code=$?

    # GNU timeout answers 124 when it stopped the command, and 137 if the
    # command had to be SIGKILLed after --kill-after. guard.sh has no trap,
    # so it stops at 60 seconds either way. A timeout writes no report.
    if [ "$exit_code" -eq 124 ] || [ "$exit_code" -eq 137 ]; then
        reply_error "Security scan timed out after 60 seconds."
        return
    fi

    cat "$tmp_out" > "$tmp_all"

    if [ -s "$tmp_err" ]; then
        printf '\n\nAdditional diagnostic output:\n' >> "$tmp_all"
        cat "$tmp_err" >> "$tmp_all"
    fi

    if ! grep -q '[^[:space:]]' "$tmp_all"; then
        printf '%s' "Security scan returned no report output." > "$tmp_all"
    fi

    # Same-dir rename: the report is replaced atomically, so a reader never
    # sees half a report.
    mv -f "$tmp_all" "$REPORT_FILE" || { reply_error "Internal Guard Service error."; return; }

    if [ "$exit_code" -eq 0 ]; then success=true; else success=false; fi
    last_updated=$(date -u +%Y-%m-%dT%H:%M:%S.%6N+00:00)

    jq -cRs \
        --argjson success "$success" \
        --argjson exitCode "$exit_code" \
        --arg lastUpdated "$last_updated" \
        '{success: $success, exitCode: $exitCode, lastUpdated: $lastUpdated, report: .}' \
        < "$REPORT_FILE" || reply_error "Internal Guard Service error."
}

# One line in, at most 1025 bytes, so a line of 1024 characters plus its
# newline is already "too large".
request_line=""
IFS= read -r -t "$READ_TIMEOUT" request_line
read_status=$?

if [ "$read_status" -gt 128 ]; then
    reply_error "Invalid request."
    exit 0
fi

if [ "${#request_line}" -ge 1024 ]; then
    reply_error "Request is too large."
else
    # One jq pass decides which of the three answers this line gets. -s
    # slurps, so trailing junk and a second JSON value are visible here: both
    # are "Invalid request.", not "Unsupported request".
    verdict=$(printf '%s' "$request_line" | jq -rs '
        if length != 1 then "invalid"
        elif (.[0] | type == "object" and length == 1 and .action == "scan")
            then "scan"
        else "unsupported" end' 2>/dev/null)

    case "$verdict" in
        scan)        run_scan ;;
        unsupported) reply_error "Unsupported request." ;;
        *)           reply_error "Invalid request." ;;
    esac
fi

exit 0

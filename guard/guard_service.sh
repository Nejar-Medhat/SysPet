#!/bin/bash
#
# SysPet Guard Service (Bash).
#
# Owns guard/socket/guard.sock and answers one line of JSON per connection.
# The request is one line, {"action":"scan"}, and the answer is one line.
#
# socat listens and forks guard_request.sh for each connection: one worker
# per connection, with the scan lock shared between them.

set -u

HERE=$(dirname "$(realpath "$0")")
PROJECT_DIR=$(dirname "$HERE")

GUARD_SCRIPT="$PROJECT_DIR/guard/guard.sh"
SOCKET_DIR="$PROJECT_DIR/guard/socket"
SOCKET_FILE="$SOCKET_DIR/guard.sock"
HANDLER="$HERE/guard_request.sh"

# guard.sh must exist before we listen.
if [ ! -f "$GUARD_SCRIPT" ]; then
    echo "guard.sh was not found." >&2
    exit 1
fi

if [ ! -f "$HANDLER" ]; then
    echo "guard_request.sh was not found." >&2
    exit 1
fi

# socat execs the handler directly, so it needs the execute bit. Git keeps it,
# but a fresh copy may not have it.
[ -x "$HANDLER" ] || chmod +x "$HANDLER" 2>/dev/null

# Socket directory. Only a directory we create gets 0700; an existing one
# keeps whatever mode it already has.
if [ ! -d "$SOCKET_DIR" ]; then
    mkdir -p -m 700 "$SOCKET_DIR" || exit 1
fi

# Stale socket cleanup. A leftover socket from a killed run is removed; any
# other file at that path is refused rather than deleted.
if [ -e "$SOCKET_FILE" ] || [ -L "$SOCKET_FILE" ]; then
    if [ ! -S "$SOCKET_FILE" ]; then
        echo "Socket path exists but is not a socket." >&2
        exit 1
    fi
    rm -f "$SOCKET_FILE" || exit 1
fi

echo "SysPet Guard Service started."
echo "Socket: $SOCKET_FILE"

# mode=0600: the socket is owner read and write only, nobody else.
# fork is one handler per connection.
# exec makes socat PID 1, so docker compose stop reaches it with SIGTERM.
exec socat UNIX-LISTEN:"$SOCKET_FILE",fork,mode=0600 EXEC:"$HANDLER"

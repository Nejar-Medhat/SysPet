#!/usr/bin/env python3

import json
import os
import socket
import socketserver
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock

PROJECT_DIR = Path(__file__).resolve().parent.parent
GUARD_SCRIPT = PROJECT_DIR / "guard" / "guard.sh"
REPORT_DIR = PROJECT_DIR / "guard" / "reports"
REPORT_FILE = REPORT_DIR / "latest-report.txt"

SOCKET_DIR = PROJECT_DIR / "guard" / "socket"
SOCKET_FILE = SOCKET_DIR / "guard.sock"
SOCKET_DIR.mkdir(parents=True, exist_ok=True)

scan_lock = Lock()


def save_report(content):
    REPORT_DIR.mkdir(parents=True, exist_ok=True)

    with tempfile.NamedTemporaryFile(
        mode="w",
        encoding="utf-8",
        dir=REPORT_DIR,
        prefix=".security-report-",
        delete=False
    ) as temporary:
        temporary.write(content)
        temporary_path = Path(temporary.name)

    os.replace(temporary_path, REPORT_FILE)


def run_scan():
    if not scan_lock.acquire(blocking=False):
        return {
            "success": False,
            "error": "A security scan is already running."
        }

    try:
        result = subprocess.run(
            ["/bin/bash", str(GUARD_SCRIPT)],
            cwd=str(PROJECT_DIR),
            capture_output=True,
            text=True,
            timeout=60,
            check=False
        )

        report = result.stdout

        if result.stderr:
            report += "\n\nAdditional diagnostic output:\n"
            report += result.stderr

        if not report.strip():
            report = "Security scan returned no report output."

        save_report(report)

        return {
            "success": result.returncode == 0,
            "exitCode": result.returncode,
            "lastUpdated": datetime.now(timezone.utc).isoformat(),
            "report": report
        }

    except subprocess.TimeoutExpired:
        return {
            "success": False,
            "error": "Security scan timed out after 60 seconds."
        }

    except Exception as error:
        return {
            "success": False,
            "error": str(error)
        }

    finally:
        scan_lock.release()


class GuardRequestHandler(socketserver.StreamRequestHandler):

    def handle(self):
        try:
            request_line = self.rfile.readline(1025)

            if len(request_line) > 1024:
                response = {
                    "success": False,
                    "error": "Request is too large."
                }
            else:
                request = json.loads(request_line.decode("utf-8"))

                if request != {"action": "scan"}:
                    response = {
                        "success": False,
                        "error": "Unsupported request."
                    }
                else:
                    response = run_scan()

        except (json.JSONDecodeError, UnicodeDecodeError):
            response = {
                "success": False,
                "error": "Invalid request."
            }

        except Exception:
            response = {
                "success": False,
                "error": "Internal Guard Service error."
            }

        self.wfile.write(
            (json.dumps(response) + "\n").encode("utf-8")
        )


class GuardUnixServer(socketserver.ThreadingMixIn,
                      socketserver.UnixStreamServer):
    daemon_threads = True


def main():
    if not GUARD_SCRIPT.is_file():
        raise FileNotFoundError("guard.sh was not found.")

    SOCKET_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)

    if SOCKET_FILE.exists() or SOCKET_FILE.is_symlink():
        if not SOCKET_FILE.is_socket():
            raise RuntimeError("Socket path exists but is not a socket.")
        SOCKET_FILE.unlink()

    with GuardUnixServer(str(SOCKET_FILE), GuardRequestHandler) as server:
        os.chmod(SOCKET_FILE, 0o600)

        print("SysPet Guard Service started.")
        print("Socket:", SOCKET_FILE)

        try:
            server.serve_forever()
        finally:
            if SOCKET_FILE.exists() and SOCKET_FILE.is_socket():
                SOCKET_FILE.unlink()


if __name__ == "__main__":
    main()

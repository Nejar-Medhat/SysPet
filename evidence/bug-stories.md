# Bug stories

Each story is recorded from the log lines and terminal output below. Stories 1 and 2 have no screenshot: those bugs only showed in the broken state and that code no longer exists. Story 3 has a screenshot, and it is a reproduction taken on 2026-12-08, not the original incident.

## 1. The pet got stuck on Scared

**What happened.** The pet showed `(O_O)!` and would not go back to Happy, even
though nothing suspicious was running on the machine.

**The real error.** The guard dog wrote an
alert on a line that was not a failed login at all.

**What I thought.** I thought the guard dog had caught a real brute-force
attempt on SSH, so I spent a long time reading `/var/log/auth.log` looking for
an attacker.

**What it really was.** My failed-login check used a regex that was far too
broad: it looked for "authentication failure" anywhere in a line. When I typed
my own sudo password wrong, sudo logged a line containing that phrase, so my own
typo raised a security alert and locked the pet in Scared.

**The fix.** I narrowed the check so it only matches real SSH failures (lines
from sshd containing "Failed password"), and it now ignores sudo lines
completely.

## 2. Feverish never appeared

**What happened.** I made a few zombie processes to test the Feverish mood and
the pet showed Tired instead. It never showed `(>_<)` no matter how many zombies
I made.

**The real error.** The face kept
reporting Tired while `Zombie_Count` in the log was clearly over my threshold of
3.

**What I thought.** I thought my zombie count was wrong, so I checked `ps` again
and again, and the zombies were definitely there.

**What it really was.** The mood checks ran in order and the Tired and Hungry
branches came first. Making zombies also pushes the CPU up, so the Tired branch
matched first and the script never reached the zombie check below it. Feverish
was unreachable exactly when it should have shown.

**The fix.** I moved the Feverish check above the softer moods, so a high zombie
count wins over Tired.

## 3. Editing the script changed nothing

**What happened.** I fixed a line in `brain/brain.sh`, saved it, and the pet
behaved exactly as before.

**The real error.** The container kept
printing the old output, while `git diff` showed my change was definitely saved
on disk.

**Screenshot (reproduction, 2026-12-08).** `3-edit-no-effect.png`: the file on disk says EDITED while the running container still prints the old line. I redid the edit on purpose to capture it, because the original incident was not photographed.

**What I thought.** I thought my edit was wrong, so I rewrote the same logic
three different ways and none of them worked.

**What it really was.** The container had read `brain.sh` when it started. A
bind mount means the file on disk changes, but the process already running
inside the container does not re-read it, so I was testing the old code the
whole time.

**The fix.** After every edit to a script I now run
`sudo docker compose restart` before testing again.

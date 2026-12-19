# Stress diary: Ahmed

Machine: HP laptop, Windows 11, Ubuntu on WSL 2. Host: eatsh@eatsh. Date: 2026-12-08.
SysPet running in Docker (brain, collector, web), dashboard at http://localhost:3000.
Thresholds from config/thresholds.env: CPU 50%, RAM 80%, DISK 85%, one reading every 4 s, and a mood needs 3 readings over the threshold (12 s).

## 1. CPU to Tired, 18:45:49 - 18:47:07

Command:
    for i in $(seq 1 $(nproc)); do yes > /dev/null & done
    ... then, 30 seconds later: pkill yes

Eight loops on the eight cores. CPU sat at 99.75 - 99.88% and the load average rose from 7.06 to 7.73, so the pet turned Tired. After pkill yes the CPU fell back, the pet returned to Happy, and once it stayed idle it went to Sleeping.

History lines from collector/system.log:
    2026-12-08 18:45:49,99.75,7.85,1,960525,602254,7.06,2.71,1.00,0.00,0.00
    2026-12-08 18:47:07,99.75,7.75,1,971598,622291,7.73,3.89,1.54,0.00,0.00

Screenshot: ahmed-cpu-tired.jpeg

## 2. Disk to Hungry, 18:54:02 - 18:56:01

Command:
    date; fallocate -l 900G big.tmp; df -h
    ... then: date; rm big.tmp

The 1 GB the brief suggests is 0.1% of a 1 TB filesystem, so it cannot reach the 85% threshold. We allocated a large sparse file instead: fallocate reserves the blocks without writing data, so it is quick and safe to delete.

df showed /dev/sdd at 903G used, 54G available, 95%. The pet turned Hungry. After rm big.tmp the disk went back to 1% and the pet returned to Sleeping.

History lines: collector/system.log between 18:54:02 and 18:56:01, disk column at 95.

Screenshot: ahmed-disk-hungry.jpeg

## 3. Memory to 86%, 19:00:09 - 19:08:42

Command:
    date; python3 -c "x=bytearray(6*1024**3); input()"

6 GB held until Enter. RAM reached 86.05%, above the 80% RAM threshold, while CPU stayed at 0% and the disk at 1%, so the change came from memory alone. After Enter the memory was released and RAM fell back to 7.86%.

History lines from collector/system.log:
    2026-12-08 19:07:12,0.00,86.08,1,1133654,870724,0.07,0.12,0.45,0.00,0.00
    2026-12-08 19:08:28,0.12,85.84,1,1139161,878333,0.07,0.10,0.42,0.00,0.00

Screenshot: ahmed-memory.jpeg

## What the three runs show

Each experiment moved one metric over its threshold and the pet followed: CPU to Tired at 99.75%, disk to Hungry at 95%, memory to 86% with the CPU and disk untouched. The history lines carry the same numbers as the screenshots, so the moods and the recorded data agree.

## What I ran
- Tired test: CPU stress -> CPU reached 99.75%
- Hungry test: disk fill -> disk reached 95%
- Memory test: memory stress -> memory reached 85%

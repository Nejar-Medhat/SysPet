# Stress Diary - Ahmed Hisham

Machine: HP laptop, Windows 11, Ubuntu running under WSL 2.
Host: eatsh@eatsh
SysPet running in Docker (brain, collector, web), dashboard at http://localhost:3000.
Run date: 8 December 2026, 17:52-17:58 EET.

## Experiment 1 - CPU

Command:
    date; top -bn1 | head -20

No process was using more than 10% CPU. The highest line was top itself at 10.0% for the single sample; every other process was at 0.4% or below.

SysPet's own reading, from the collector log:
    Time: 2026-12-08 17:21:23
    CPU: 0.37%
    Load Average: 0.20, 0.09, 0.08

The live Monitoring page at 17:58 showed CPU Usage 0.00%.

## Experiment 2 - Disk

Command:
    date; df -h
Time printed: Tue Dec 8 17:52:28 EET 2026

The WSL filesystem (/dev/sdd) is 1007G with 2.3G used and 954G available, 1% used. The Windows C: drive is 238G with 150G used and 88G available (64%). E: and F: are at 1% each.

SysPet reported the same: Disk: 1%.

## Experiment 3 - Memory

Command:
    date; free -h
Time printed: Tue Dec 8 17:53:08 EET 2026

7.7Gi total, 602Mi used, 6.8Gi free, 462Mi in buff/cache, 7.1Gi available. Swap: 2.0Gi total, 0B used.

SysPet reported RAM 7.72% and Swap Used 0.00%. 602Mi out of 7.7Gi is about 7.8%, so the two agree.

## What the runs show

The laptop stayed far inside its limits: CPU idle, 1% of the 1TB filesystem used, about 8% of RAM. SysPet's readings match what the system commands reported. Because the machine was idle, Fatosa's mood moved from "Happy" to "Sleeping - your system has been inactive", which is what the mood logic should do.

## Evidence

- ahmed-1-cpu.jpeg - top output with the dashboard open
- ahmed-2-disk.jpeg - date; df -h
- ahmed-3-memory.jpeg - date; free -h
- ahmed-4-collector.jpeg - collector log lines with timestamps and the live Monitoring page

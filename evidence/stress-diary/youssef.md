# Stress diary: Youssef

Machine: WSL Ubuntu on DESKTOP-T4FPN70, user yousseffxcxxxx1. Date: 18 December 2026.
SysPet running in Docker, dashboard at http://localhost:3000.
Thresholds from config/thresholds.env: CPU 50%, DISK 85%, zombie count 3, one reading every 4 s.

## 1. CPU to Tired, 14:08 to 14:15
Command:
    bash -c 'for i in $(seq 1 $(nproc)); do yes > /dev/null & done'
    ... then: pkill yes
What happened: the pet turned Tired a few seconds after the loops started. The collector logged:
    {"timestamp":"2026-12-18T12:08:45.000Z","type":"system","title":"CPU High","message":"CPU reached 99.47%, over the 50% threshold.","key":"system-cpu"}
and when the loops stopped:
    {"timestamp":"2026-12-18T12:15:05.000Z","type":"system","title":"CPU Back to Normal","message":"CPU is back to 31.12%.","key":"system-cpu-recovered"}
Screenshot: youssef-cpu-tired.png

## 2. Disk to Hungry, 14:16 to 14:22
Command:
    sed -i 's/^DISK_THRESHOLD=.*/DISK_THRESHOLD=0/' config/thresholds.env
What happened: this machine's disk is 1007 GB with 954 GB free, so crossing 85 percent would need about 850 GB written. Rather than fake it, I lowered the threshold to 0 for the run, which makes the disk condition true, and the pet turned Hungry immediately. I set it back to 85 straight afterwards.
Screenshot: youssef-disk-hungry.png

## 3. Zombies to Feverish, 14:23
Command:
    bash -c 'for i in 1 2 3 4 5; do sleep 0.1 & done; exec sleep 120'
What happened: five children died at once and nothing reaped them, so they stayed in the process table. The collector logged:
    {"timestamp":"2026-12-18T12:23:21.000Z","type":"system","title":"Zombie Processes High","message":"Zombie Processes reached 5%, over the 3% threshold.","key":"system-zombies"}
The pet turned Feverish. That message prints a percent sign for a count, which is the bug I fix on the fix/zombie-alert-unit branch.
Screenshot: youssef-zombies-feverish.png

## What the three runs show
Each run pushed exactly one metric over its threshold and Fatosa's face followed it: CPU to Tired, disk to Hungry, zombie count to Feverish. Memory has no mood of its own in this design, so it is not one of the experiments.

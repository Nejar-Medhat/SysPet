# Stress diary: Nada

Machine: Nadas-MacBook-Pro (macOS Terminal, approved by the TA). Date: 2026-12-08.

## 1. CPU, 15:14
Command: `yes > /dev/null & yes > /dev/null & sleep 30; top -l 1 | head -4`
Result: CPU 10.5% user, 25.69% sys, 64.24% idle. Two loops on a many-core Mac did not saturate the CPU. Stopped with `pkill yes`.

## 2. Disk, 15:20
Command: `mkfile -n 5g big.tmp; df -h /; rm -f big.tmp`
Result: disk 5% used of 460Gi. 5 GB is too small to move the percentage.

## 3. Memory, 15:21
Command: `python3 -c "d=bytearray(500*1024*1024); import time; time.sleep(10)"; vm_stat | head -5`
Result: vm_stat read after the 10 seconds, pages free 297736.

Screenshots: nada-1-cpu.png, nada-2-disk.png, nada-3-memory.png.

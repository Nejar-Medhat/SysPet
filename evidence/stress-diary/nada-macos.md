# Portability run: macOS

Machine: macOS on Apple Silicon (arm64), Docker Desktop 29.10.2, git 2.54.0.
Date: 18 December 2026.
SysPet running in Docker, dashboard at http://localhost:3000.

This is a separate run from the 8 December stress diary in nada.md. It does not replace it. It tests one question: does SysPet build and run on a machine that is not Linux?

## What I ran
git clone https://github.com/Nejar-Medhat/SysPet.git ~/SysPet
cd ~/SysPet
docker compose up -d --build

All images built (9/9). Four containers came up: guard, brain, collector, web.

## What I saw
- The dashboard loaded on the first try and showed Fatosa with CPU, memory, disk, zombie processes and the trend chart.
- After a few quiet minutes with no activity, the pet moved to Sleeping on its own.
- Readings at rest: CPU 0.08%, memory 7.23%, disk 48.00%, zombies 0.00.

## What I found
On macOS, Docker Desktop runs the containers inside a Linux virtual machine. The collector reads its metrics from inside the container, so it measures that Linux VM, not the Mac itself.

I loaded the Mac CPU with 8 yes processes and the dashboard CPU stayed at 0.08%. The metric never moved, because the load was on the Mac while the collector was looking at the VM.

So the app builds and runs on macOS, but host-level CPU and memory readings on a Mac do not describe the Mac. On Ubuntu and WSL the container sees the real system, which is why the CPU and disk experiments work there.

Conclusion: run the demo on Ubuntu or WSL. On macOS the readings describe the Docker VM.

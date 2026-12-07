# Stress diary

Three experiments run on Nejar's VM (`nejar@nejar-virtual-machine`, Ubuntu 64-bit
inside VMware Workstation). Each one records the command, the time, the readings
from `collector/system.log`, and a screenshot of Fatosa changing mood.

## 1. CPU: 2026-12-07, 17:18 to 17:44

**Command**

```
yes >/dev/null & yes >/dev/null &
```

Stopped afterwards with `pkill yes`.

**Times and readings**

| time | CPU | what |
| --- | --- | --- |
| 17:18:06 | 8.08% | before the test, machine idle |
| 17:18:32 | | the two `yes` loops start |
| 17:19:15 | 100.00% | first reading over the threshold |
| 17:44:00 | 100.00% | still saturated, load 5.63 |

**Matching history lines**

```
2026-12-07 17:18:06,8.08,59.14,58,...
2026-12-07 17:19:15,100.00,64.47,58,...
2026-12-07 17:44:00,100.00,61.86,58,...
```

**Mood:** Tired.

**Screenshot:** `1-cpu-tired.png`. The terminal on the left shows `nejar@nejar-virtual-machine` running the stress command; the dashboard on the right reads Tired. This shot was retaken at 19:43 with a shorter run (`for i in 1 2 3 4; do yes > /dev/null & done; sleep 35`), because the first attempt did not show the hostname; the table above records the 17:18 run.

**What this test found.** The face had no Tired rule at all. A busy CPU only ever
showed up as the Brain's forecast, and the forecast was overriding the real
reading, so the pet sat on Worried while the CPU was pinned at 100%. Fixed in
`web/app.js`: `determineMood` now has Tired and Hungry, and a forecast can only
change the face when the live reading is Happy.

## 2. Disk: 2026-12-07, 17:51

**Commands**

```
fallocate -l 9G big.tmp
df -h /
rm -f big.tmp
```

**Times and readings**

| time | disk | what |
| --- | --- | --- |
| 17:51:27 | 58% | before the test |
| 17:51:27 | 91% | after the 9 GB file was allocated (25G of 29G used) |
| 17:51:45 | 91% | the collector's own reading |

**Matching history line**

```
2026-12-07 17:51:45,64.82,61.75,91,...
```

**Mood:** Hungry.

**Screenshot:** `2-disk-hungry.png`. Same arrangement: the terminal shows the 9 GB file and `df` at 92 percent, and the dashboard reads Hungry. This shot was retaken at 19:47 at 92 percent; the table above records the 17:51 run at 91 percent.

**What this test found.** My first attempt (2026-11-27, `fallocate -l 50M`) never
moved the number, because 50 MB is a rounding error on a 29 GB disk. 9 GB was
enough to cross the 85% threshold. It also showed that Hungry has to be checked
before Tired: the browser alone keeps the CPU above 50%, so a Tired check first
would hide a full disk forever. That is the same mistake as the Feverish bug, and
the order is now Hungry, then Tired.

## 3. Memory: 2026-11-27, 13:16

**Command**

```
python3 -c 'import time; data = bytearray(32 * 1024 * 1024); print("32 MB allocated for 10 seconds"); time.sleep(10); del data; print("Memory released")'
```

**Times and readings**

| time | RAM | what |
| --- | --- | --- |
| before | 62.10% | machine idle with the browser open |
| during | 63.62% | 32 MB held for 10 seconds |
| after | 62.43% | memory released |

**Mood:** no change, and that is the honest result.

**Why there is no screenshot for this one.** RAM is not one of the seven moods in
this design: the brief gives faces to CPU, disk, temperature, security, prediction
and idleness, not to memory. The collector does record RAM and the Brain uses it,
but no face is attached to it, so there is no mood change to photograph. The
experiment is documented by its history lines instead. Pushing RAM past 80% would
need roughly 6 GB more, and it would still not change Fatosa's face.

## 4. Zombie processes: 2026-12-07, 20:05 to 20:07

**What I did.** Started a parent process that forks five children which exit
straight away while the parent keeps sleeping. The children stay in the process
table as zombies until the parent exits.

**What the Senses recorded.** The tenth field of `collector/system.log` is the
zombie count:

```
2026-12-07 20:06:24,66.50,68.37,59,51758964,2555573,2.93,2.59,2.57,5,20.90
2026-12-07 20:06:45,69.00,68.47,59,51759590,2555756,2.53,2.52,2.54,5,20.90
2026-12-07 20:06:50,70.20,68.48,59,51759770,2555756,2.40,2.49,2.54,0,20.90
```

**Mood:** Feverish, from the first reading that saw five zombies until the parent
exited.

**Screenshot:** `3-feverish-zombies.png`. The terminal on the left shows the five
`<defunct>` entries and `nejar@nejar-virtual-machine`; the dashboard on the right
reads Feverish.

**What this test showed.** Feverish fires at three zombies or more, which is the
threshold in `config/thresholds.env`. It also showed why the zombie check has to
sit above Tired: the CPU was around 67 percent for the whole test, so with Tired
first the face would have said Tired and the zombies would have stayed invisible,
which is the same mistake that hid Feverish before.

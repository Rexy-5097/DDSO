#!/bin/bash
cd /mnt/c/Users/RONIT/OneDrive/Desktop/Project_Epoch/block

printf '\n== ACTIVE PROCESSES ==\n'
ps -ef | grep -E 'trace-cmd|fio|make|gcc|cc1|ld|modpost|insmod|rmmod|losetup|run_ddso_wsl' | grep -v grep || true

printf '\n== STOP PROCESSES ==\n'
sudo pkill -INT -f 'trace-cmd|fio|run_ddso_wsl.sh' || true
sudo pkill -TERM -f 'make|gcc|cc1|ld|modpost|insmod' || true
sleep 3

printf '\n== REMAINING PROCESSES ==\n'
ps -ef | grep -E 'trace-cmd|fio|make|gcc|cc1|ld|modpost|insmod|rmmod|losetup|run_ddso_wsl' | grep -v grep || true

printf '\n== RECENT KERNEL LOG ==\n'
sudo dmesg | tail -n 80 || true

printf '\n== ARTIFACTS ==\n'
ls -lah artifacts 2>/dev/null || true

printf '\n== BUILD LOG TAIL ==\n'
test -f artifacts/build.log && tail -n 120 artifacts/build.log || echo 'no build.log'

printf '\n== CLEAN LOG TAIL ==\n'
test -f artifacts/clean.log && tail -n 80 artifacts/clean.log || echo 'no clean.log'

printf '\n== DMESG LOG TAIL ==\n'
test -f artifacts/dmesg.log && tail -n 120 artifacts/dmesg.log || echo 'no dmesg.log'

printf '\n== TRACE SUMMARY ==\n'
test -f artifacts/trace_summary.txt && cat artifacts/trace_summary.txt || echo 'no trace_summary.txt'

printf '\n== TRACE FILE STATUS ==\n'
test -f artifacts/ddso_trace.txt && tail -n 80 artifacts/ddso_trace.txt || echo 'no ddso_trace.txt'
test -f artifacts/ddso_trace.dat && ls -lh artifacts/ddso_trace.dat || true

printf '\n== SCHEDULER STATUS ==\n'
ls /sys/block | grep '^loop' || true
for dev in /sys/block/loop*/queue/scheduler; do
  [ -e "$dev" ] && echo "--- $dev ---" && cat "$dev"
done

printf '\n== LOOP DEVICES ==\n'
losetup -a || true
lsblk -d -o NAME,SIZE,MODEL,TYPE || true
findmnt -no SOURCE / || true

printf '\n== KERNEL BUILD TREE ==\n'
uname -r
ls -ld /lib/modules/$(uname -r)/build || true
test -f /lib/modules/$(uname -r)/build/Module.symvers && echo MODSYM_OK || echo MODSYM_MISSING

@echo off
echo Setting up DDSO Module...
wsl.exe -e sudo bash -c "losetup -d /dev/loop0 2>/dev/null || true"
wsl.exe -e sudo rm -f /tmp/loop_test.img
wsl.exe -e sudo truncate -s 10G /tmp/loop_test.img
wsl.exe -e sudo losetup /dev/loop0 /tmp/loop_test.img

wsl.exe -e sudo bash -c "cd /mnt/c/Users/RONIT/OneDrive/Desktop/Project_Epoch/block && rmmod ddso 2>/dev/null || true && insmod ddso.ko"

echo Starting Backend Server...
cd %~dp0
node server.mjs

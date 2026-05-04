#!/bin/bash
# Start backend in WSL as root

echo "Setting up loop0 and DDSO..."
sudo losetup -d /dev/loop0 2>/dev/null || true
sudo rm -f /tmp/loop_test.img
sudo truncate -s 10G /tmp/loop_test.img
sudo losetup /dev/loop0 /tmp/loop_test.img

cd /home/ronit/Project_Epoch/block
sudo rmmod ddso 2>/dev/null || true
sudo insmod ddso.ko

echo ddso | sudo tee /sys/block/loop0/queue/scheduler
echo 1 | sudo tee /sys/kernel/tracing/events/ddso/enable

echo "Starting WebSocket backend..."
cd /mnt/c/Users/RONIT/OneDrive/Desktop/Project_Epoch/dashboard
sudo env "PATH=$PATH" node server.mjs

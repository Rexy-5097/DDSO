# DDSO Visualization Dashboard

A real-time, glassmorphism-themed Next.js dashboard for visualizing the Dynamic Disk Scheduling Optimizer (DDSO) algorithm switches, queue depth, and variance telemetry from the WSL2 kernel.

## Architecture

* **Backend (Node.js)**: Runs inside WSL as `root`. Reads directly from `/sys/kernel/tracing/trace_pipe` and hosts a WebSocket/HTTP server on `8765`. It acts as a bridge between the kernel block layer and the browser.
* **Frontend (Next.js + React)**: Runs on the Windows host. Uses Framer Motion for morphing animations, Recharts for variance/depth charts, and WebSocket for real-time scrolling logs.

## Prerequisites

Ensure you have successfully built the `ddso.ko` module in the `Project_Epoch/block` directory.

## How to Run

You need two terminal windows: one in WSL (for the backend) and one in Windows (for the frontend).

### 1. Start the Backend (WSL)
Open your WSL terminal (Ubuntu/Debian) and navigate to the dashboard directory:
```bash
cd /mnt/c/Users/RONIT/OneDrive/Desktop/Project_Epoch/dashboard
chmod +x start_backend.sh
sudo ./start_backend.sh
```
*Note: This script will automatically handle removing any old ddso module, mounting the loop0 test device, inserting the module, setting the scheduler, enabling the tracepoints, and spinning up the Node server.*

### 2. Start the Frontend (Windows)
Open a standard Windows Command Prompt or PowerShell, navigate to the dashboard directory, and run the batch file:
```cmd
cd C:\Users\RONIT\OneDrive\Desktop\Project_Epoch\dashboard
start_frontend.bat
```
This will start the Next.js development server. Open your browser and go to:
**http://localhost:3000**

## Usage

1. Watch the **Algorithm Indicator** morph dynamically as the scheduler detects different workloads.
2. Monitor the **Variance & Depth Telemetry** charts updating in real-time.
3. Observe raw kernel `ddso_switch` events flowing in the right **Trace Stream** panel.
4. Use the **Workload Generator** buttons (Sequential, Random, Mixed, Extreme) to trigger `fio` jobs directly into the kernel loop device and watch the scheduler respond instantly.

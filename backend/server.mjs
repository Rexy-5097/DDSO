import express from 'express';
import { WebSocketServer } from 'ws';
import cors from 'cors';
import { spawn, exec } from 'child_process';
import http from 'http';

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

let currentFio = null;

// Initialize trace and scheduler
exec('wsl.exe -e sudo bash -c "echo ddso > /sys/block/loop0/queue/scheduler"');
exec('wsl.exe -e sudo bash -c "echo 0 > /sys/kernel/tracing/events/ddso/enable"');
exec('wsl.exe -e sudo bash -c "echo 1 > /sys/kernel/tracing/events/ddso/ddso_switch/enable"');
exec('wsl.exe -e sudo bash -c "echo 1 > /sys/kernel/tracing/events/ddso/ddso_dispatch/enable"');

// Broadcast to all connected clients
const broadcast = (data) => {
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(JSON.stringify(data));
    }
  });
};

// Spawn cat process to read trace_pipe via WSL
const traceProcess = spawn('wsl.exe', ['-e', 'sudo', 'cat', '/sys/kernel/tracing/trace_pipe']);

let dispatchCount = 0;
let lastAlgo = 0;
let lastVariance = 0;

traceProcess.stdout.on('data', (data) => {
  const lines = data.toString().split('\n');
  lines.forEach((line) => {
    if (!line.trim()) return;
    
    // Parse ddso_dispatch events
    if (line.includes('ddso_dispatch')) {
      dispatchCount++;
      if (dispatchCount % 20 !== 0) return;

      const depthMatch = line.match(/depth=(\d+)/);
      if (depthMatch) {
        const depth = parseInt(depthMatch[1]);
        
        console.log(`POINT:\nalgo: ${lastAlgo} variance: ${lastVariance} depth: ${depth}\n`);

        broadcast({
          event: 'dispatch',
          depth,
          variance: lastVariance,
          algo: lastAlgo
        });
      }
      return;
    }
    
    // Parse ddso_switch events
    if (line.includes('ddso_switch')) {
      const algoMatch = line.match(/algo=(\d+)/);
      const varMatch = line.match(/variance=(\d+)/);
      
      if (algoMatch && varMatch) {
        const algo = parseInt(algoMatch[1]);
        const variance = parseInt(varMatch[1]);
        
        lastAlgo = algo;
        lastVariance = variance;
        
        console.log("SWITCH UPDATE:", {
          algo: lastAlgo,
          variance: lastVariance
        });

        // Depth is optional on switch, but if present we could parse it
        const depthMatch = line.match(/depth=(\d+)/);
        const depth = depthMatch ? parseInt(depthMatch[1]) : 0;
        
        broadcast({
          event: 'switch',
          algo,
          variance,
          depth,
          raw: line.trim()
        });
      }
    }
  });
});

traceProcess.stderr.on('data', (data) => {
  console.error(`Trace Error: ${data}`);
});

// Workload API
app.post('/workload', (req, res) => {
  const { type } = req.body;
  
  if (currentFio) {
    currentFio.kill();
  }

  let fioArgs = ['-e', 'sudo', 'fio'];
  
  broadcast({ type: 'log', raw: `[SYSTEM] Triggering workload: ${type}` });

  if (type === 'seq') {
    fioArgs.push('--name=seq', '--filename=/dev/loop0', '--rw=read', '--bs=128k', '--size=1G', '--iodepth=32', '--ioengine=libaio', '--direct=1');
  } else if (type === 'rand') {
    fioArgs.push('--name=rand', '--filename=/dev/loop0', '--rw=randread', '--bs=4k', '--size=1G', '--iodepth=64', '--ioengine=libaio', '--direct=1');
  } else if (type === 'mix') {
    fioArgs.push('--name=mix', '--filename=/dev/loop0', '--rw=randrw', '--rwmixread=50', '--bs=4k', '--size=1G', '--iodepth=128', '--numjobs=4', '--ioengine=libaio', '--direct=1');
  } else if (type === 'extreme') {
    fioArgs.push('--name=extreme', '--filename=/dev/loop0', '--rw=randrw', '--rwmixread=50', '--bs=4k', '--size=2G', '--iodepth=256', '--numjobs=8', '--ioengine=libaio', '--direct=1');
  }

  if (fioArgs.length > 3) {
    currentFio = spawn('wsl.exe', fioArgs);
    
    currentFio.on('close', () => {
      broadcast({ type: 'log', raw: `[SYSTEM] Workload ${type} completed.` });
      currentFio = null;
    });
  }

  res.json({ success: true, type });
});

wss.on('connection', (ws) => {
  console.log('Client connected');
  ws.on('close', () => console.log('Client disconnected'));
});

const PORT = 8765;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`DDSO Backend running on http://0.0.0.0:${PORT}`);
});

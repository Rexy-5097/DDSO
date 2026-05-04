"use client";

import { useCallback, useEffect, useState, useRef } from 'react';
import AlgorithmIndicator from '@/components/AlgorithmIndicator';
import RealTimeGraph from '@/components/RealTimeGraph';
import TraceStream from '@/components/TraceStream';
import WorkloadControl from '@/components/WorkloadControl';
import SystemStatus from '@/components/SystemStatus';

export interface DDSOEvent {
  time: number;
  algo: number;
  variance: number;
  depth: number;
};

type DDSOWebSocketMessage = {
  type?: string;
  event?: string;
  timestamp?: number;
  algo?: number;
  variance?: number;
  depth?: number;
  raw?: string;
};

export default function Home() {
  const [algo, setAlgo] = useState(0);
  const [variance, setVariance] = useState(0);
  const [depth, setDepth] = useState(0);
  const [history, setHistory] = useState<DDSOEvent[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);

  const appendLog = useCallback((log: string) => {
    setLogs((prev) => [...prev, log].slice(-50));
  }, []);

  const tickRef = useRef(0);
  const lastAlgoRef = useRef(0);
  const lastVarianceRef = useRef(0);

  const updateState = useCallback((data: DDSOWebSocketMessage) => {
    // Both 'switch' and 'dispatch' update depth.
    if (data.depth !== undefined) setDepth(data.depth);
    
    // 'switch' events update algo and variance.
    if (data.event === 'switch') {
      if (data.algo !== undefined) {
        setAlgo(data.algo);
        lastAlgoRef.current = data.algo;
      }
      if (data.variance !== undefined) {
        setVariance(data.variance);
        lastVarianceRef.current = data.variance;
      }
      
      console.log("SWITCH UPDATE:", {
        algo: lastAlgoRef.current,
        variance: lastVarianceRef.current
      });
      // DO NOT push graph point here
      return;
    }

    if (data.event === 'dispatch') {
      setHistory((prev) => {
        const currentDepth = data.depth !== undefined ? data.depth : 0;
        const currentAlgo = lastAlgoRef.current;
        const currentVariance = lastVarianceRef.current;

        tickRef.current += 1;

        console.log("POINT:", {
          algo: currentAlgo,
          variance: currentVariance,
          depth: currentDepth
        });

        const updated = [
          ...prev,
          {
            time: tickRef.current,
            variance: currentVariance,
            depth: currentDepth,
            algo: currentAlgo,
          }
        ];
        return updated.slice(-300);
      });
    }
  }, [algo, variance]);

  useEffect(() => {
    const ws = new WebSocket('ws://localhost:8765');
    
    ws.onopen = () => {
      setIsConnected(true);
      appendLog('[SYSTEM] Connected to DDSO WebSocket Backend');
    };

    ws.onmessage = (event) => {
      try {
        const data: DDSOWebSocketMessage = JSON.parse(event.data);

        // We want to handle BOTH 'switch' and 'dispatch' events
        if (
          data.event === 'switch' ||
          data.event === 'dispatch' ||
          (data.type === 'trace' && data.event === 'ddso_switch') ||
          (data.type === 'trace' && data.event === 'ddso_dispatch')
        ) {
          updateState(data);
          if (data.raw) appendLog(data.raw);
          return;
        }

        if (data.type === 'log') {
          appendLog(data.raw || '');
        }
      } catch (err) {
        console.error('Failed to parse message', event.data, err);
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      appendLog('[SYSTEM] Disconnected from DDSO WebSocket Backend');
    };

    return () => ws.close();
  }, [appendLog, updateState]);



  console.log("GRAPH DATA:", history);

  return (
    <main className="min-h-screen w-full bg-neutral-950 text-neutral-50 overflow-x-hidden font-sans selection:bg-cyan-500/30">
      <div className="fixed inset-0 z-0 opacity-20 pointer-events-none">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-cyan-900/10 via-neutral-950/0 to-neutral-950/0" />
      </div>

      <div className="relative z-10 w-full max-w-[1800px] mx-auto p-6 flex flex-col gap-6">
        <header className="flex justify-between items-end border-b border-white/10 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              DDSO Kernel Optimizer
            </h1>
            <p className="text-neutral-400 text-sm mt-1">Real-time Block Scheduler Telemetry</p>
          </div>
          <SystemStatus 
            isConnected={isConnected} 
            depth={depth} 
            variance={variance} 
          />
        </header>

        <div className="grid grid-cols-12 gap-6 h-auto min-h-[calc(100vh-140px)]">
          {/* LEFT PANEL: Active Algorithm (4 cols) */}
          <div className="col-span-12 lg:col-span-4">
            <AlgorithmIndicator algo={algo} depth={depth} variance={variance} />
          </div>

          {/* CENTER PANEL: Graphs (5 cols) */}
          <div className="col-span-12 lg:col-span-5 flex flex-col">
            <div className="h-full bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-4 flex flex-col">
              <h2 className="text-xs uppercase tracking-wide text-gray-400 font-semibold mb-4 shrink-0">Telemetry Graph</h2>
              <div className="flex-1 min-h-[300px] bg-black/40 rounded-lg p-4">
                <RealTimeGraph data={history} />
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Trace Stream (3 cols) */}
          <div className="col-span-12 lg:col-span-3">
            <TraceStream logs={logs} />
          </div>

          {/* BOTTOM ROW: Workload Controls */}
          <div className="col-span-12 mt-auto">
            <WorkloadControl isConnected={isConnected} />
          </div>
        </div>
      </div>
    </main>
  );
}

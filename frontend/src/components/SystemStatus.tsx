"use client";

import { Activity, Server, Zap } from "lucide-react";

interface SystemStatusProps {
  isConnected: boolean;
  depth: number;
  variance: number;
}

export default function SystemStatus({ isConnected, depth, variance }: SystemStatusProps) {
  return (
    <div className="flex items-center gap-4 text-sm">
      <div className="flex flex-col items-end">
        <div className="flex items-center gap-2">
          <span className="text-neutral-400">Status</span>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-900 border border-white/10">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className={isConnected ? 'text-green-400' : 'text-red-400'}>
              {isConnected ? 'LIVE' : 'OFFLINE'}
            </span>
          </div>
        </div>
      </div>

      <div className="h-8 w-px bg-white/10 mx-2" />

      <div className="flex items-center gap-6 text-neutral-300">
        <div className="flex items-center gap-2">
          <Server className="w-4 h-4 text-neutral-500" />
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-neutral-500">Target</span>
            <span className="font-mono">loop0</span>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-cyan-500" />
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-neutral-500">Queue Depth</span>
            <span className="font-mono font-medium">{depth}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-purple-500" />
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-neutral-500">Variance</span>
            <span className="font-mono font-medium">{(variance / 1000).toFixed(1)}k</span>
          </div>
        </div>
      </div>
    </div>
  );
}

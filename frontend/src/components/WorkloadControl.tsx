"use client";

import { useState } from "react";
import { PlayCircle, Shuffle, LayoutGrid, Flame } from "lucide-react";

export default function WorkloadControl({ isConnected }: { isConnected: boolean }) {
  const [activeWorkload, setActiveWorkload] = useState<string | null>(null);

  const runWorkload = async (type: string) => {
    if (!isConnected) return;
    setActiveWorkload(type);
    
    try {
      await fetch("http://localhost:8765/workload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });
    } catch (e) {
      console.error(e);
    } finally {
      setTimeout(() => setActiveWorkload(null), 2000);
    }
  };

  const workloads = [
    { id: 'seq', name: 'Sequential', icon: PlayCircle, color: 'hover:bg-emerald-500/20 hover:text-emerald-400 hover:border-emerald-500/50' },
    { id: 'rand', name: 'Random I/O', icon: Shuffle, color: 'hover:bg-blue-500/20 hover:text-blue-400 hover:border-blue-500/50' },
    { id: 'mix', name: 'Heavy Mixed', icon: LayoutGrid, color: 'hover:bg-purple-500/20 hover:text-purple-400 hover:border-purple-500/50' },
    { id: 'extreme', name: 'Extreme Saturation', icon: Flame, color: 'hover:bg-orange-500/20 hover:text-orange-400 hover:border-orange-500/50' },
  ];

  return (
    <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-4 w-full">
      <h2 className="text-xs uppercase tracking-wide text-gray-400 font-semibold mb-4">Workload Simulation</h2>
      <div className="grid grid-cols-4 gap-6 w-full">
        {workloads.map((w) => (
          <button
            type="button"
            key={w.id}
            onClick={(e) => {
              e.preventDefault();
              runWorkload(w.id);
            }}
            disabled={!isConnected || activeWorkload !== null}
            className={`flex flex-col justify-center items-center gap-3 py-6 px-4 rounded-xl border bg-black/40 text-sm font-semibold text-neutral-300 transition-all duration-300 ${w.color} ${
              activeWorkload === w.id 
                ? 'opacity-50 border-white/20 scale-95' 
                : 'border-white/5 hover:scale-[1.02] hover:shadow-lg'
            } disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <w.icon className="w-6 h-6 opacity-80" />
            {w.name}
          </button>
        ))}
      </div>
    </div>
  );
}

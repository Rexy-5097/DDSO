"use client";

import { motion, AnimatePresence } from 'framer-motion';

const ALGO_MAP = {
  0: { name: "FIFO", color: "text-blue-400", border: "border-blue-500/30", bg: "bg-blue-500/10" },
  1: { name: "SSTF", color: "text-yellow-400", border: "border-yellow-500/30", bg: "bg-yellow-500/10" },
  2: { name: "BATCH", color: "text-red-400", border: "border-red-500/30", bg: "bg-red-500/10" },
} as const;

interface Props {
  algo: number;
  depth?: number;
  variance?: number;
}

export default function AlgorithmIndicator({ algo, depth = 0, variance = 0 }: Props) {
  const current = ALGO_MAP[algo as keyof typeof ALGO_MAP] || ALGO_MAP[0];

  return (
    <div className="h-full bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-6 flex flex-col items-center justify-between relative overflow-hidden">
      <h2 className="text-xs uppercase tracking-wide text-gray-400 font-semibold w-full text-left">Active Scheduling Mode</h2>
      
      <div className={`relative flex items-center justify-center w-[220px] h-[220px] rounded-full ${current.bg} ${current.border} border transition-colors duration-700 my-4`}>
        <AnimatePresence mode="wait">
          <motion.div
            key={current.name}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className={`text-5xl font-black tracking-tight ${current.color}`}
          >
            {current.name}
          </motion.div>
        </AnimatePresence>
        
        {/* Minimal transition ring */}
        <motion.div 
          animate={{ scale: [1, 1.03, 1], opacity: [0.1, 0.02, 0.1] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          className={`absolute inset-0 rounded-full border border-current ${current.color}`}
        />
      </div>
      
      <div className="w-full flex justify-between items-center bg-black/20 rounded-lg p-3 border border-white/5">
        <div className="flex flex-col items-start">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Queue Depth</span>
          <span className="font-mono text-lg text-cyan-400">{depth}</span>
        </div>
        <div className="h-8 w-px bg-white/10" />
        <div className="flex flex-col items-end">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Variance</span>
          <span className="font-mono text-lg text-purple-400">{(variance / 1000).toFixed(1)}k</span>
        </div>
      </div>
    </div>
  );
}

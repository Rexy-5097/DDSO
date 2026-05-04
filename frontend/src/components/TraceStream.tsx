"use client";

import { useEffect, useRef } from "react";
import { Terminal } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function TraceStream({ logs }: { logs: string[] }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  return (
    <div className="h-full bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-4 flex flex-col min-h-0 overflow-hidden relative">
      <h2 className="text-xs uppercase tracking-wide text-gray-400 font-semibold mb-4 shrink-0 flex items-center gap-2">
        <Terminal className="w-4 h-4 text-neutral-500" />
        Trace Stream
      </h2>
      
      <div className="flex-1 overflow-y-auto font-mono text-[10px] leading-relaxed flex flex-col gap-1 custom-scrollbar pr-2">
        <AnimatePresence initial={false}>
          {logs.map((log, i) => {
            const isSwitch = log.includes("ddso_switch");
            const isSystem = log.includes("[SYSTEM]");
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -5 }}
                animate={{ opacity: 1, x: 0 }}
                className={`py-1 px-1.5 rounded ${
                  isSwitch
                    ? "text-cyan-300 bg-cyan-900/10 border border-cyan-500/20" 
                    : isSystem
                    ? "text-neutral-500 font-semibold"
                    : "text-neutral-600"
                }`}
              >
                {log}
              </motion.div>
            );
          })}
        </AnimatePresence>
        <div ref={endRef} />
      </div>
    </div>
  );
}

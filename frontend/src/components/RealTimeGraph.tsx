"use client";

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { DDSOEvent } from '@/app/page';

export default function RealTimeGraph({ data }: { data: DDSOEvent[] }) {
  if (data.length === 0) {
    return <div className="h-full flex items-center justify-center text-neutral-600 font-mono text-sm">Waiting for kernel telemetry...</div>;
  }
  
  return (
    <div className="w-full h-[400px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <XAxis dataKey="time" hide />
          <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#a855f7' }} axisLine={false} tickLine={false} width={64} />
          <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#22d3ee' }} axisLine={false} tickLine={false} width={64} />
          
          <Tooltip
            contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
            labelStyle={{ display: 'none' }}
            itemStyle={{ fontSize: '11px', fontFamily: 'sans-serif', fontWeight: 500 }}
          />
          <Legend wrapperStyle={{ fontSize: '11px', color: '#a3a3a3', paddingTop: '10px' }} />
          
          <Line yAxisId="left" type="monotone" dataKey="variance" stroke="#a855f7" strokeWidth={2} dot={false} isAnimationActive={false} name="Variance" />
          <Line yAxisId="right" type="stepAfter" dataKey="depth" stroke="#22d3ee" strokeWidth={2} dot={false} isAnimationActive={false} name="Depth" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export default function Chart({ data, unit }: { data: { name: string; value: number }[]; unit: string }) {
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
          <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#59dfff" stopOpacity={0.35} /><stop offset="1" stopColor="#59dfff" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid stroke="rgba(255,255,255,.07)" vertical={false} />
          <XAxis dataKey="name" stroke="#a2aec5" fontSize={12} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis stroke="#a2aec5" fontSize={12} tickLine={false} axisLine={false} />
          <Tooltip formatter={(v) => [`${v} ${unit}`, '']} separator="" contentStyle={{ background: '#111a2e', border: '1px solid #2a3856', borderRadius: 12, fontSize: 13 }} />
          <Area dataKey="value" stroke="#59dfff" strokeWidth={2.5} fill="url(#fill)" dot={{ r: 3, fill: '#59dfff' }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

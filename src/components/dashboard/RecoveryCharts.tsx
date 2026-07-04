"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { INK, SERIES, tooltipStyle } from "./viz";

export interface RecoveryDatum {
  day: string;
  avgHrv: number | null;
  restingHr: number | null;
}

function Panel({
  data,
  dataKey,
  name,
  color,
  unit,
}: {
  data: RecoveryDatum[];
  dataKey: "avgHrv" | "restingHr";
  name: string;
  color: string;
  unit: string;
}) {
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1 text-xs text-zinc-400">{name}</p>
      <ResponsiveContainer width="100%" height={160}>
        <LineChart data={data} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
          <CartesianGrid stroke={INK.grid} vertical={false} />
          <XAxis
            dataKey="day"
            tick={{ fill: INK.muted, fontSize: 10 }}
            tickFormatter={(d: string) => d.slice(5)}
            tickLine={false}
            axisLine={{ stroke: INK.grid }}
            minTickGap={28}
          />
          <YAxis
            domain={["auto", "auto"]}
            tick={{ fill: INK.muted, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v} ${unit}`} />
          <Line
            type="monotone"
            dataKey={dataKey}
            name={name}
            stroke={color}
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** HRV and resting HR as small multiples (different units — never one axis). */
export default function RecoveryCharts({ data }: { data: RecoveryDatum[] }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Panel data={data} dataKey="avgHrv" name="Avg HRV (ms)" color={SERIES.violet} unit="ms" />
      <Panel data={data} dataKey="restingHr" name="Resting HR (bpm)" color={SERIES.red} unit="bpm" />
    </div>
  );
}

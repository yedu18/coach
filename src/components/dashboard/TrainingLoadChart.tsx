"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { INK, SERIES, tooltipStyle } from "./viz";

export interface LoadDatum {
  week: string; // e.g. "2026-24"
  actualKm: number | null;
  plannedKm: number | null;
}

/** Weekly running volume; planned km shares the unit so one axis is correct. */
export default function TrainingLoadChart({ data }: { data: LoadDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <ComposedChart data={data} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid stroke={INK.grid} vertical={false} />
        <XAxis
          dataKey="week"
          tick={{ fill: INK.muted, fontSize: 11 }}
          tickFormatter={(w: string) => `W${w.slice(5)}`}
          tickLine={false}
          axisLine={{ stroke: INK.grid }}
        />
        <YAxis
          tick={{ fill: INK.muted, fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          unit="km"
        />
        <Tooltip
          contentStyle={tooltipStyle}
          cursor={{ fill: "rgba(255,255,255,0.04)" }}
          formatter={(v) => `${Number(v).toFixed(1)} km`}
        />
        <Legend wrapperStyle={{ fontSize: 12, color: INK.secondary }} />
        <Bar
          dataKey="actualKm"
          name="Actual"
          fill={SERIES.blue}
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
        />
        <Line
          type="monotone"
          dataKey="plannedKm"
          name="Planned"
          stroke={INK.secondary}
          strokeDasharray="5 4"
          strokeWidth={2}
          dot={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

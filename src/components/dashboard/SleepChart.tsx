"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { INK, SERIES, tooltipStyle } from "./viz";

export interface SleepDatum {
  day: string;
  deepH: number | null;
  remH: number | null;
  lightH: number | null;
}

export default function SleepChart({ data }: { data: SleepDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: -18, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke={INK.grid} vertical={false} />
        <XAxis
          dataKey="day"
          tick={{ fill: INK.muted, fontSize: 11 }}
          tickFormatter={(d: string) => d.slice(5)}
          tickLine={false}
          axisLine={{ stroke: INK.grid }}
          minTickGap={24}
        />
        <YAxis
          tick={{ fill: INK.muted, fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          unit="h"
        />
        <Tooltip
          contentStyle={tooltipStyle}
          cursor={{ fill: "rgba(255,255,255,0.04)" }}
          formatter={(v) => `${Number(v).toFixed(1)} h`}
        />
        <Legend wrapperStyle={{ fontSize: 12, color: INK.secondary }} />
        <Bar dataKey="deepH" name="Deep" stackId="s" fill={SERIES.blue} />
        <Bar dataKey="remH" name="REM" stackId="s" fill={SERIES.aqua} />
        <Bar
          dataKey="lightH"
          name="Light"
          stackId="s"
          fill={SERIES.yellow}
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

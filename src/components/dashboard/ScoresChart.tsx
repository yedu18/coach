"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { INK, SERIES, tooltipStyle } from "./viz";

export interface ScoreDatum {
  day: string;
  sleepScore: number | null;
  readinessScore: number | null;
}

export default function ScoresChart({ data }: { data: ScoreDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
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
          domain={[40, 100]}
          tick={{ fill: INK.muted, fontSize: 11 }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12, color: INK.secondary }} />
        <Line
          type="monotone"
          dataKey="sleepScore"
          name="Sleep score"
          stroke={SERIES.blue}
          strokeWidth={2}
          dot={false}
        />
        <Line
          type="monotone"
          dataKey="readinessScore"
          name="Readiness"
          stroke={SERIES.aqua}
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

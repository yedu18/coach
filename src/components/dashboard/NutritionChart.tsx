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

export interface NutritionDatum {
  day: string;
  proteinG: number;
  carbsG: number;
  fatG: number;
  calories: number;
}

export default function NutritionChart({ data }: { data: NutritionDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid stroke={INK.grid} vertical={false} />
        <XAxis
          dataKey="day"
          tick={{ fill: INK.muted, fontSize: 11 }}
          tickFormatter={(d: string) => d.slice(5)}
          tickLine={false}
          axisLine={{ stroke: INK.grid }}
          minTickGap={16}
        />
        <YAxis
          tick={{ fill: INK.muted, fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          unit="g"
        />
        <Tooltip
          contentStyle={tooltipStyle}
          cursor={{ fill: "rgba(255,255,255,0.04)" }}
          formatter={(v, name) => [`${Math.round(Number(v))} g`, name]}
          labelFormatter={(day, payload) => {
            const cal = payload?.[0]?.payload?.calories;
            return cal ? `${day} · ${Math.round(cal)} kcal` : String(day);
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12, color: INK.secondary }} />
        <Bar dataKey="proteinG" name="Protein" stackId="m" fill={SERIES.blue} />
        <Bar dataKey="carbsG" name="Carbs" stackId="m" fill={SERIES.aqua} />
        <Bar
          dataKey="fatG"
          name="Fat"
          stackId="m"
          fill={SERIES.yellow}
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

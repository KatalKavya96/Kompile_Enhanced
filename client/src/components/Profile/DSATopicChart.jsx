import React, { useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  LabelList,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

function DSATopicChart({ allTopicData = [] }) {
  const INITIAL_VISIBLE = 10;
  const [showAll, setShowAll] = useState(false);

  if (!allTopicData || allTopicData.length === 0) {
    return (
      <div className="w-full bg-card rounded-xl border border-border p-5 text-foreground">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
          DSA Topic Analysis
        </h2>
        <p className="text-subtle-foreground text-sm">No DSA topic data available</p>
      </div>
    );
  }

  const visibleData = showAll
    ? allTopicData
    : allTopicData.slice(0, INITIAL_VISIBLE);

  const chartHeight = Math.max(visibleData.length * 36, 120);

  return (
    <div className="w-full bg-card rounded-xl border border-border p-5 text-foreground">
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-5">
        DSA Topic Analysis
      </h2>
      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart
          layout="vertical"
          data={visibleData}
          margin={{ top: 0, right: 40, left: 10, bottom: 0 }}
        >
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="topic"
            width={140}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "color-mix(in srgb, var(--foreground) 4%, transparent)" }}
            contentStyle={{
              background: "var(--muted)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              color: "var(--foreground)",
            }}
            formatter={(value) => [value, "Solved"]}
          />
          <Bar dataKey="count" fill="var(--primary)" radius={[0, 4, 4, 0]}>
            <LabelList
              dataKey="count"
              position="inside"
              fill="white"
              fontSize={11}
              fontWeight="bold"
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {allTopicData.length > INITIAL_VISIBLE && (
        <button
          onClick={() => setShowAll((prev) => !prev)}
          className="mt-4 w-full text-center text-brand hover:text-brand text-sm font-semibold underline underline-offset-2 transition-colors"
        >
          {showAll
            ? "Show less ↑"
            : `Show more (${allTopicData.length - INITIAL_VISIBLE} more) ↓`}
        </button>
      )}
    </div>
  );
}

export default DSATopicChart;

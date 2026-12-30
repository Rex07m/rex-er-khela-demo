import { useState } from "react";
import { motion } from "framer-motion";
import type { HistoryEntry, LabelPct } from "@/types/portfolio";
import { formatCompact, formatIndianNumber } from "@/lib/PortfolioContext";

type ChartMetricKey = "followers" | "totalReach" | "totalSaves";

const METRIC_LABELS: Record<ChartMetricKey, { label: string; color: string }> = {
  followers: { label: "Followers", color: "#faf2e1" },
  totalReach: { label: "Total Reach", color: "#ff3b47" },
  totalSaves: { label: "Total Saves", color: "#f59e0b" },
};

export function GrowthTimelineChart({ history }: { history: HistoryEntry[] }) {
  const [selectedMetric, setSelectedMetric] = useState<ChartMetricKey>("followers");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const validPoints = history
    .map((entry) => ({
      entry,
      val: entry[selectedMetric],
    }))
    .filter((pt): pt is { entry: HistoryEntry; val: number } => pt.val !== null && pt.val >= 0);

  const activeColor = METRIC_LABELS[selectedMetric].color;

  const width = 640;
  const height = 220;
  const padX = 36;
  const padY = 26;

  const maxVal = validPoints.length ? Math.max(...validPoints.map((p) => p.val), 1) : 1;
  const minVal = validPoints.length ? Math.min(...validPoints.map((p) => p.val)) : 0;
  const span = Math.max(maxVal - minVal, 1);

  const coords = validPoints.map((pt, idx) => {
    const x =
      validPoints.length === 1
        ? width / 2
        : padX + (idx / (validPoints.length - 1)) * (width - padX * 2);
    const y =
      validPoints.length === 1
        ? height / 2
        : height - padY - ((pt.val - minVal) / span) * (height - padY * 2);
    return { x, y, ...pt };
  });

  const linePath =
    coords.length > 1
      ? coords.map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ")
      : "";

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height - padY} L ${coords[0].x.toFixed(1)} ${height - padY} Z`
      : "";

  return (
    <div className="card-3d p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-glass)] pb-4">
        <div>
          <span className="font-mono-tech text-xs tracking-wider text-[var(--accent-red-text)] uppercase">
            SNAPSHOT TIMELINE
          </span>
          <h3 className="font-display mt-1 text-xl font-bold">Manual Dashboard History</h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(METRIC_LABELS) as ChartMetricKey[]).map((key) => {
            const active = selectedMetric === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedMetric(key)}
                className={`font-mono-tech cursor-pointer rounded-full px-3 py-1 text-[11px] uppercase transition ${
                  active
                    ? "bg-[var(--accent-red)] font-semibold text-[#faf2e1]"
                    : "border border-[var(--border-glass)] bg-[var(--bg-deep)] text-[var(--text-body)] hover:border-[var(--border-red)]"
                }`}
              >
                {METRIC_LABELS[key].label}
              </button>
            );
          })}
        </div>
      </div>

      {coords.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center text-center">
          <p className="text-sm text-[var(--text-body)]">
            No recorded snapshots yet for{" "}
            <strong className="text-[var(--bg-cream)]">
              {METRIC_LABELS[selectedMetric].label}
            </strong>
            .
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Record updates from the separate Admin Website to grow this chart over time.
          </p>
        </div>
      ) : (
        <div className="mt-4">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-52 w-full overflow-visible"
            role="img"
            aria-label={`${METRIC_LABELS[selectedMetric].label} trend chart`}
          >
            <defs>
              <linearGradient id="rexBengalAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={activeColor} stopOpacity="0.34" />
                <stop offset="100%" stopColor={activeColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {[0, 0.5, 1].map((t) => {
              const y = padY + t * (height - padY * 2);
              const val = Math.round(maxVal - t * span);
              return (
                <g key={t}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="rgba(250,242,225,0.14)"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={padX - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#b6a48b"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatCompact(val)}
                  </text>
                </g>
              );
            })}

            {coords.length > 1 && (
              <>
                <path d={areaPath} fill="url(#rexBengalAreaGrad)" />
                <motion.path
                  key={selectedMetric + coords.length}
                  d={linePath}
                  fill="none"
                  stroke={activeColor}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                />
              </>
            )}

            {coords.map((pt, idx) => {
              const isHover = hoveredIdx === idx;
              return (
                <g
                  key={pt.entry.id}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHover ? 7 : 5}
                    fill="#090709"
                    stroke={activeColor}
                    strokeWidth="3"
                  />
                  <text
                    x={pt.x}
                    y={height - 6}
                    textAnchor="middle"
                    fill="#e4d5ba"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pt.entry.label.slice(0, 14)}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-glass)] pt-3 text-xs text-[var(--text-body)]">
            {hoveredIdx !== null && coords[hoveredIdx] ? (
              <span>
                <strong className="text-[var(--bg-cream)]">
                  {coords[hoveredIdx].entry.label}:
                </strong>{" "}
                {formatIndianNumber(coords[hoveredIdx].val)} {METRIC_LABELS[selectedMetric].label}
              </span>
            ) : (
              <span>
                Latest recorded{" "}
                <strong className="text-[var(--text-main)]">
                  {METRIC_LABELS[selectedMetric].label}
                </strong>
                : {formatIndianNumber(coords[coords.length - 1].val)}
              </span>
            )}
            <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
              {coords.length} snapshot{coords.length === 1 ? "" : "s"} logged
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function AnimatedRatioBars({
  items,
  accentColor = "linear-gradient(90deg, #dc2626, #faf2e1)",
}: {
  items: LabelPct[];
  accentColor?: string;
}) {
  return (
    <div className="space-y-3.5">
      {items.map((item, idx) => (
        <div key={`${item.label}-${idx}`}>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-[var(--text-body)]">{item.label}</span>
            <span className="font-mono-tech font-medium text-[var(--text-main)]">{item.pct}%</span>
          </div>
          <div className="kit-bar-track">
            <motion.div
              initial={{ width: 0 }}
              whileInView={{ width: `${Math.min(100, Math.max(0, item.pct))}%` }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="kit-bar-fill"
              style={{ background: accentColor }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

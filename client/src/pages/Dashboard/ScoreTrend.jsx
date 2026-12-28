import { useState } from "react";
import { Card } from "../../components/ui/index.js";

/** Score % of the latest tests, oldest to newest. Tap a point for its details. */
export default function ScoreTrend({ results = [] }) {
  const [picked, setPicked] = useState(null);
  const data = [...results].reverse();
  if (data.length < 2) return null;

  const pts = data.map((r, i) => ({
    x: (i / (data.length - 1)) * 100,
    y: 100 - Math.max(0, Math.min(100, Number(r.percentage) || 0)),
  }));
  const line = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const change = Math.round((Number(data.at(-1).percentage) || 0) - (Number(data[0].percentage) || 0));
  const sel = picked === null ? null : data[picked];

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold text-fg">Score trend</h2>
        <p className={`text-sm font-bold ${change >= 0 ? "text-success" : "text-danger"}`}>
          {change >= 0 ? "+" : ""}{change} points over {data.length} tests
        </p>
      </div>
      <div className="qx-trend">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={`0,100 ${line} 100,100`} fill="currentColor" opacity="0.12" />
          <polyline points={line} fill="none" stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>
        {pts.map((p, i) => (
          <button
            key={data[i].resultId || i}
            type="button"
            aria-pressed={picked === i}
            aria-label={`Test ${i + 1}: ${data[i].percentage}%`}
            onClick={() => setPicked(i)}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          />
        ))}
      </div>
      <p className="text-sm text-fg-muted" aria-live="polite">
        {sel ? `${sel.testTitle}: ${sel.percentage}% score, ${sel.accuracyPercent}% accuracy` : "Tap a point to see that test."}
      </p>
    </Card>
  );
}

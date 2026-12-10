import type { SubjectScore } from "@/lib/diagnosis/scoring";

const W = 420;
const H = 340;
const CX = W / 2;
const CY = H / 2 + 6;
const R = 120;

function point(i: number, n: number, value: number): [number, number] {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return [CX + Math.cos(angle) * ((R * value) / 100), CY + Math.sin(angle) * ((R * value) / 100)];
}

const toPoints = (values: number[]) =>
  values.map((v, i) => point(i, values.length, v).join(",")).join(" ");

// 7科目の定着度（塗り）と正答率（線）のレーダーチャート
export function RadarChart({ subjects }: { subjects: SubjectScore[] }) {
  const n = subjects.length;
  return (
    <figure className="space-y-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full max-w-md mx-auto"
        role="img"
        aria-label="7科目の定着度と正答率のレーダーチャート"
      >
        {[25, 50, 75, 100].map((level) => (
          <polygon
            key={level}
            points={toPoints(subjects.map(() => level))}
            className="fill-none stroke-border"
          />
        ))}
        {subjects.map((s, i) => {
          const [x, y] = point(i, n, 100);
          const [lx, ly] = point(i, n, 122);
          const anchor = Math.abs(lx - CX) < 8 ? "middle" : lx > CX ? "start" : "end";
          return (
            <g key={s.code}>
              <line x1={CX} y1={CY} x2={x} y2={y} className="stroke-border" />
              <text
                x={lx}
                y={ly}
                textAnchor={anchor}
                dominantBaseline="middle"
                className="fill-foreground text-[13px]"
              >
                {s.short}
                <tspan className="fill-muted-foreground"> {s.mastery ?? "–"}</tspan>
              </text>
            </g>
          );
        })}
        <polygon
          points={toPoints(subjects.map((s) => s.accuracy ?? 0))}
          className="fill-none stroke-muted-foreground stroke-2 [stroke-dasharray:4_4]"
        />
        <polygon
          points={toPoints(subjects.map((s) => s.mastery ?? 0))}
          className="fill-primary/20 stroke-primary stroke-[2.5]"
          strokeLinejoin="round"
        />
      </svg>
      <figcaption className="flex justify-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded-sm bg-primary" />
          定着度
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block w-3 h-0.5 bg-muted-foreground" />
          正答率
        </span>
      </figcaption>
    </figure>
  );
}

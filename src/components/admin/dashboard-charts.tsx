"use client";

import { chartCeiling } from "@/lib/admin-dashboard-stats";

type Point = {
  label: string;
  revenue: number;
  orders: number;
  items: number;
  danang: number;
  dalat: number;
  danangRevenue: number;
  dalatRevenue: number;
};

const DANANG = "#2F6FED";
const DALAT = "#C24712";
const WOOD = "#B58B65";

function compactMoney(value: number) {
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${millions % 1 === 0 ? millions.toFixed(0) : millions.toFixed(1)}M`;
  }
  if (value >= 1000) return `${Math.round(value / 1000)}k`;
  return String(Math.round(value));
}

function axisValues(max: number, integer: boolean) {
  if (!integer) return [0, max / 2, max];
  if (max <= 1) return [0, 1];
  const mid = Math.round(max / 2);
  if (mid <= 0 || mid >= max) return [0, max];
  return [0, mid, max];
}

function Axis({
  max,
  pad,
  innerH,
  innerW,
  format,
  integer = false,
}: {
  max: number;
  pad: { t: number; l: number };
  innerH: number;
  innerW: number;
  format: (value: number) => string;
  integer?: boolean;
}) {
  return (
    <>
      {axisValues(max, integer).map((value) => {
        const step = max > 0 ? value / max : 0;
        const y = pad.t + innerH - step * innerH;
        return (
          <g key={value}>
            <line
              x1={pad.l}
              x2={pad.l + innerW}
              y1={y}
              y2={y}
              stroke="#ead9cc"
              strokeWidth="1"
            />
            <text
              x={pad.l - 6}
              y={y + 3}
              textAnchor="end"
              className="admin-dash-axis"
            >
              {format(value)}
            </text>
          </g>
        );
      })}
    </>
  );
}

export function DashboardCharts({
  points,
  labels,
  city = "all",
  showCityMix = false,
}: {
  points: Point[];
  labels: {
    revenue: string;
    orders: string;
    cityMix: string;
    danang: string;
    dalat: string;
  };
  city?: "all" | "danang" | "dalat";
  /** When All cities is selected — stacked Da Nang / Da Lat bars. */
  showCityMix?: boolean;
}) {
  if (!points.length) return null;

  const splitCities = showCityMix && city === "all";
  const singleColor = city === "danang" ? DANANG : DALAT;
  const maxRevenue = chartCeiling(Math.max(...points.map((p) => p.revenue), 1));
  const maxOrders = chartCeiling(
    Math.max(
      ...points.map((p) =>
        splitCities ? Math.max(p.danang, p.dalat) : p.orders,
      ),
      1,
    ),
  );
  const maxOrderTotal = chartCeiling(
    Math.max(...points.map((p) => p.orders), 1),
  );
  const w = Math.max(360, points.length * 36);
  const h = 196;
  const pad = { t: 16, r: 18, b: 36, l: 44 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const gap = Math.min(10, innerW / points.length / 3);
  const barW = Math.max(6, innerW / points.length - gap);

  const lineFor = (pick: (point: Point) => number) =>
    points
      .map((p, i) => {
        const x = pad.l + i * (barW + gap) + barW / 2;
        const y = pad.t + innerH - (pick(p) / maxOrders) * innerH;
        return `${x},${y}`;
      })
      .join(" ");

  return (
    <div className="admin-dash-charts">
      <section className="admin-card admin-dash-chart-card">
        <h2>{labels.revenue}</h2>
        <div className="admin-dash-chart-scroll">
          <svg viewBox={`0 0 ${w} ${h}`} className="admin-dash-svg" role="img">
            <Axis
              max={maxRevenue}
              pad={pad}
              innerH={innerH}
              innerW={innerW}
              format={compactMoney}
            />
            {points.map((p, i) => {
              const x = pad.l + i * (barW + gap);
              const dalatH = splitCities
                ? (p.dalatRevenue / maxRevenue) * innerH
                : 0;
              const danangH = splitCities
                ? (p.danangRevenue / maxRevenue) * innerH
                : 0;
              const totalH = (p.revenue / maxRevenue) * innerH;
              return (
                <g key={`rev-${p.label}-${i}`}>
                  {splitCities ? (
                    <>
                      <rect
                        x={x}
                        y={pad.t + innerH - dalatH}
                        width={barW}
                        height={Math.max(p.dalatRevenue ? 2 : 0, dalatH)}
                        rx={3}
                        fill={DALAT}
                      />
                      <rect
                        x={x}
                        y={pad.t + innerH - dalatH - danangH}
                        width={barW}
                        height={Math.max(p.danangRevenue ? 2 : 0, danangH)}
                        rx={3}
                        fill={DANANG}
                      />
                    </>
                  ) : (
                    <rect
                      x={x}
                      y={pad.t + innerH - totalH}
                      width={barW}
                      height={Math.max(p.revenue ? 2 : 0, totalH)}
                      rx={4}
                      fill={singleColor}
                    />
                  )}
                  <text
                    x={x + barW / 2}
                    y={h - 10}
                    textAnchor="middle"
                    className="admin-dash-axis"
                  >
                    {p.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        {splitCities ? (
          <p className="admin-dash-legend">
            <span className="dot danang" /> {labels.danang}
            <span className="dot dalat" /> {labels.dalat}
          </p>
        ) : null}
      </section>

      <section className="admin-card admin-dash-chart-card">
        <h2>{labels.orders}</h2>
        <div className="admin-dash-chart-scroll">
          <svg viewBox={`0 0 ${w} ${h}`} className="admin-dash-svg" role="img">
            <Axis
              max={maxOrders}
              pad={pad}
              innerH={innerH}
              innerW={innerW}
              integer
              format={(value) => String(Math.round(value))}
            />
            {splitCities ? (
              <>
                <polyline
                  fill="none"
                  stroke={DALAT}
                  strokeWidth="3"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={lineFor((p) => p.dalat)}
                />
                <polyline
                  fill="none"
                  stroke={DANANG}
                  strokeWidth="3"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={lineFor((p) => p.danang)}
                />
              </>
            ) : (
              <polyline
                fill="none"
                stroke={city === "all" ? WOOD : singleColor}
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={lineFor((p) => p.orders)}
              />
            )}
            {points.map((p, i) => {
              const x = pad.l + i * (barW + gap) + barW / 2;
              return (
                <g key={`ord-${p.label}-${i}`}>
                  {splitCities ? (
                    <>
                      <circle
                        cx={x}
                        cy={pad.t + innerH - (p.dalat / maxOrders) * innerH}
                        r={3.5}
                        fill={DALAT}
                      />
                      <circle
                        cx={x}
                        cy={pad.t + innerH - (p.danang / maxOrders) * innerH}
                        r={3.5}
                        fill={DANANG}
                      />
                    </>
                  ) : (
                    <circle
                      cx={x}
                      cy={pad.t + innerH - (p.orders / maxOrders) * innerH}
                      r={4}
                      fill={city === "all" ? "#5C574F" : singleColor}
                    />
                  )}
                  <text
                    x={x}
                    y={h - 10}
                    textAnchor="middle"
                    className="admin-dash-axis"
                  >
                    {p.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        {splitCities ? (
          <p className="admin-dash-legend">
            <span className="dot danang" /> {labels.danang}
            <span className="dot dalat" /> {labels.dalat}
          </p>
        ) : null}
      </section>

      {showCityMix ? (
        <section className="admin-card admin-dash-chart-card admin-dash-chart-wide">
          <h2>{labels.cityMix}</h2>
          <div className="admin-dash-chart-scroll">
            <svg
              viewBox={`0 0 ${w} ${h}`}
              className="admin-dash-svg"
              role="img"
            >
              <Axis
                max={maxOrderTotal}
                pad={pad}
                innerH={innerH}
                innerW={innerW}
                integer
                format={(value) => String(Math.round(value))}
              />
              {points.map((p, i) => {
                const x = pad.l + i * (barW + gap);
                const dalatH = (p.dalat / maxOrderTotal) * innerH;
                const danangH = (p.danang / maxOrderTotal) * innerH;
                const yDalat = pad.t + innerH - dalatH;
                const yDanang = yDalat - danangH;
                return (
                  <g key={`city-${p.label}-${i}`}>
                    <rect
                      x={x}
                      y={yDalat}
                      width={barW}
                      height={Math.max(p.dalat ? 2 : 0, dalatH)}
                      rx={3}
                      fill={DALAT}
                    />
                    <rect
                      x={x}
                      y={yDanang}
                      width={barW}
                      height={Math.max(p.danang ? 2 : 0, danangH)}
                      rx={3}
                      fill={DANANG}
                    />
                    <text
                      x={x + barW / 2}
                      y={h - 10}
                      textAnchor="middle"
                      className="admin-dash-axis"
                    >
                      {p.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <p className="admin-dash-legend">
            <span className="dot danang" /> {labels.danang}
            <span className="dot dalat" /> {labels.dalat}
          </p>
        </section>
      ) : null}
    </div>
  );
}

"use client";

type Point = {
  label: string;
  revenue: number;
  orders: number;
  items: number;
  danang: number;
  dalat: number;
};

export function DashboardCharts({
  points,
  labels,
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
  /** When All cities is selected — stacked Da Nang / Da Lat bars. */
  showCityMix?: boolean;
}) {
  if (!points.length) return null;

  const maxRevenue = Math.max(...points.map((p) => p.revenue), 1);
  const maxOrders = Math.max(...points.map((p) => p.orders), 1);
  const w = Math.max(320, points.length * 36);
  const h = 180;
  const pad = { t: 16, r: 12, b: 36, l: 12 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const gap = Math.min(10, innerW / points.length / 3);
  const barW = Math.max(6, innerW / points.length - gap);

  const linePts = points
    .map((p, i) => {
      const x = pad.l + i * (barW + gap) + barW / 2;
      const y = pad.t + innerH - (p.orders / maxOrders) * innerH;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="admin-dash-charts">
      <section className="admin-card admin-dash-chart-card">
        <h2>{labels.revenue}</h2>
        <div className="admin-dash-chart-scroll">
          <svg viewBox={`0 0 ${w} ${h}`} className="admin-dash-svg" role="img">
            {points.map((p, i) => {
              const x = pad.l + i * (barW + gap);
              const bh = (p.revenue / maxRevenue) * innerH;
              const y = pad.t + innerH - bh;
              return (
                <g key={`rev-${p.label}-${i}`}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={Math.max(2, bh)}
                    rx={4}
                    fill="#C24712"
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
      </section>

      <section className="admin-card admin-dash-chart-card">
        <h2>{labels.orders}</h2>
        <div className="admin-dash-chart-scroll">
          <svg viewBox={`0 0 ${w} ${h}`} className="admin-dash-svg" role="img">
            <polyline
              fill="none"
              stroke="#B58B65"
              strokeWidth="3"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={linePts}
            />
            {points.map((p, i) => {
              const x = pad.l + i * (barW + gap) + barW / 2;
              const y = pad.t + innerH - (p.orders / maxOrders) * innerH;
              return (
                <g key={`ord-${p.label}-${i}`}>
                  <circle cx={x} cy={y} r={4} fill="#5C574F" />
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
              {points.map((p, i) => {
                const x = pad.l + i * (barW + gap);
                const total = Math.max(1, p.danang + p.dalat);
                const dalatH =
                  (p.dalat / total) * (p.orders / maxOrders) * innerH;
                const danangH =
                  (p.danang / total) * (p.orders / maxOrders) * innerH;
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
                      fill="#C24712"
                    />
                    <rect
                      x={x}
                      y={yDanang}
                      width={barW}
                      height={Math.max(p.danang ? 2 : 0, danangH)}
                      rx={3}
                      fill="#2F6FED"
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

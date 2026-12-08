"use client";

import { useId } from "react";

type SizeId = "small" | "medium" | "large" | string;

/**
 * Hand-tied bouquet preview — readable as flowers + paper wrap + ribbon,
 * not an abstract cone. Colours follow mood / wrap / ribbon swatches; size
 * changes how full the arrangement feels.
 */
export function BouquetPreviewSvg({
  mood,
  wrap,
  ribbon,
  size = "medium",
  className = "",
}: {
  mood: string;
  wrap: string;
  ribbon: string;
  size?: SizeId;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const petal = mood || "#f0d5d2";
  const petalMid = shade(petal, -14);
  const petalDeep = shade(petal, -28);
  const petalLight = shade(petal, 22);
  const paper = wrap || "#c4a574";
  const paperDeep = shade(paper, -22);
  const paperLight = shade(paper, 18);
  const bow = ribbon || "#c07a76";
  const bowDeep = shade(bow, -18);
  const bowLight = shade(bow, 16);
  const leaf = mixToward(petal, "#4a5c3a", 0.72);
  const leafDeep = shade(leaf, -20);

  const fullness =
    size === "small" ? 0.86 : size === "large" ? 1.12 : 1;
  const bloomCount =
    size === "small" ? "compact" : size === "large" ? "lush" : "classic";

  const g = (name: string) => `${name}-${uid}`;

  return (
    <div
      className={`relative overflow-hidden rounded-[1.5rem] bg-[linear-gradient(165deg,#fffaf6_0%,#f3e7dc_55%,#ebe0d4_100%)] ${className}`.trim()}
      aria-hidden
    >
      <svg
        viewBox="0 0 320 400"
        className="h-full w-full"
        role="img"
        focusable="false"
      >
        <defs>
          <radialGradient id={g("bloomHalo")} cx="50%" cy="38%" r="48%">
            <stop offset="0%" stopColor={petalLight} stopOpacity="0.55" />
            <stop offset="55%" stopColor={petal} stopOpacity="0.2" />
            <stop offset="100%" stopColor={petal} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={g("paperGrad")} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={paperLight} />
            <stop offset="45%" stopColor={paper} />
            <stop offset="100%" stopColor={paperDeep} />
          </linearGradient>
          <linearGradient id={g("paperInner")} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={paperLight} stopOpacity="0.95" />
            <stop offset="100%" stopColor={paper} stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id={g("ribbonGrad")} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={bowLight} />
            <stop offset="50%" stopColor={bow} />
            <stop offset="100%" stopColor={bowDeep} />
          </linearGradient>
          <filter id={g("soft")} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow
              dx="0"
              dy="6"
              stdDeviation="8"
              floodColor="#1a1714"
              floodOpacity="0.12"
            />
          </filter>
        </defs>

        {/* Soft floor shadow */}
        <ellipse
          cx="160"
          cy="372"
          rx="70"
          ry="10"
          fill="#1a1714"
          opacity="0.08"
        />

        <g
          transform={`translate(160 210) scale(${fullness}) translate(-160 -210)`}
          filter={`url(#${g("soft")})`}
        >
          {/* Outer kraft / wrap sheet — folded paper silhouette */}
          <path
            d="M78 168
               C95 155 118 150 138 152
               L152 248
               C128 268 112 300 108 336
               L78 318
               C72 268 70 210 78 168 Z"
            fill={`url(#${g("paperGrad")})`}
          />
          <path
            d="M242 168
               C225 155 202 150 182 152
               L168 248
               C192 268 208 300 212 336
               L242 318
               C248 268 250 210 242 168 Z"
            fill={`url(#${g("paperGrad")})`}
          />
          {/* Front wrap panel with fold */}
          <path
            d="M118 175
               C140 162 180 162 202 175
               L208 250
               C196 278 176 318 160 348
               C144 318 124 278 112 250 Z"
            fill={`url(#${g("paperInner")})`}
          />
          {/* Fold creases */}
          <path
            d="M130 190 L148 320"
            stroke={paperDeep}
            strokeWidth="1.2"
            fill="none"
            opacity="0.28"
          />
          <path
            d="M190 190 L172 320"
            stroke={paperDeep}
            strokeWidth="1.2"
            fill="none"
            opacity="0.22"
          />
          <path
            d="M160 185 L160 345"
            stroke="#fff"
            strokeWidth="1.4"
            fill="none"
            opacity="0.18"
          />
          {/* Paper edge highlight */}
          <path
            d="M118 175 C140 162 180 162 202 175"
            stroke={paperLight}
            strokeWidth="2"
            fill="none"
            opacity="0.55"
          />

          {/* Stems gathered in the wrap */}
          <g stroke={leafDeep} strokeWidth="2.2" fill="none" opacity="0.55">
            <path d="M148 200 C146 250 150 300 156 340" />
            <path d="M160 195 C160 250 160 300 160 345" />
            <path d="M172 200 C174 250 170 300 164 340" />
          </g>

          {/* Ribbon wrap around the neck */}
          <path
            d="M118 248
               C132 236 148 232 160 232
               C172 232 188 236 202 248
               C188 258 172 262 160 262
               C148 262 132 258 118 248 Z"
            fill={`url(#${g("ribbonGrad")})`}
          />
          <path
            d="M124 250 C140 242 180 242 196 250"
            stroke={bowLight}
            strokeWidth="1.5"
            fill="none"
            opacity="0.55"
          />

          {/* Ribbon bow — left loop */}
          <path
            d="M160 246
               C148 232 124 228 112 240
               C104 250 112 266 128 268
               C140 270 152 260 160 250 Z"
            fill={bow}
          />
          <path
            d="M152 248 C140 238 124 236 116 244 C112 250 118 260 130 260"
            fill={bowLight}
            opacity="0.45"
          />
          {/* Right loop */}
          <path
            d="M160 246
               C172 232 196 228 208 240
               C216 250 208 266 192 268
               C180 270 168 260 160 250 Z"
            fill={bow}
          />
          <path
            d="M168 248 C180 238 196 236 204 244 C208 250 202 260 190 260"
            fill={bowLight}
            opacity="0.4"
          />
          {/* Knot */}
          <ellipse cx="160" cy="250" rx="9" ry="8" fill={bowDeep} />
          <ellipse cx="160" cy="248" rx="6" ry="4" fill={bowLight} opacity="0.5" />
          {/* Tails */}
          <path
            d="M154 256
               C148 278 142 300 136 318
               C148 310 156 288 158 268 Z"
            fill={bow}
            opacity="0.95"
          />
          <path
            d="M166 256
               C172 278 178 300 184 318
               C172 310 164 288 162 268 Z"
            fill={bowDeep}
            opacity="0.92"
          />
          <path
            d="M156 258 C152 280 148 300 144 312"
            stroke={bowLight}
            strokeWidth="1"
            fill="none"
            opacity="0.35"
          />

          {/* Bloom halo */}
          <ellipse
            cx="160"
            cy="128"
            rx="108"
            ry="100"
            fill={`url(#${g("bloomHalo")})`}
          />

          {/* Greenery under blooms */}
          <Leaf cx={108} cy={168} rot={-48} fill={leaf} deep={leafDeep} />
          <Leaf cx={212} cy={166} rot={42} fill={leaf} deep={leafDeep} />
          <Leaf cx={128} cy={186} rot={-18} fill={leafDeep} deep={leaf} scale={0.85} />
          <Leaf cx={192} cy={184} rot={22} fill={leafDeep} deep={leaf} scale={0.85} />
          {bloomCount !== "compact" ? (
            <>
              <Leaf cx={96} cy={140} rot={-70} fill={leaf} deep={leafDeep} scale={0.75} />
              <Leaf cx={224} cy={138} rot={68} fill={leaf} deep={leafDeep} scale={0.75} />
            </>
          ) : null}

          {/* Flower heads — rose-like petals, layered for depth */}
          {bloomCount === "lush" ? (
            <>
              <Rose cx={102} cy={148} r={22} c={petalMid} mid={petalDeep} light={petalLight} />
              <Rose cx={218} cy={146} r={22} c={petalDeep} mid={petalMid} light={petal} />
              <Rose cx={160} cy={78} r={24} c={petalLight} mid={petal} light={petalLight} />
            </>
          ) : null}
          <Rose cx={128} cy={118} r={28} c={petal} mid={petalMid} light={petalLight} />
          <Rose cx={192} cy={116} r={27} c={petalMid} mid={petalDeep} light={petal} />
          <Rose cx={160} cy={108} r={32} c={petalLight} mid={petal} light={petalLight} />
          <Rose cx={146} cy={152} r={24} c={petalDeep} mid={petalMid} light={petal} />
          <Rose cx={178} cy={150} r={23} c={petal} mid={petalDeep} light={petalMid} />
          {bloomCount !== "compact" ? (
            <Rose cx={160} cy={138} r={18} c={petalMid} mid={petalDeep} light={petalLight} />
          ) : (
            <Rose cx={160} cy={136} r={16} c={petalMid} mid={petalDeep} light={petalLight} />
          )}
          {/* Small filler buds */}
          <Bud cx={118} cy={96} r={10} c={petalDeep} />
          <Bud cx={202} cy={94} r={10} c={petalMid} />
          {bloomCount === "lush" ? (
            <>
              <Bud cx={140} cy={86} r={8} c={petal} />
              <Bud cx={180} cy={84} r={8} c={petalDeep} />
            </>
          ) : null}
        </g>
      </svg>
    </div>
  );
}

function Rose({
  cx,
  cy,
  r,
  c,
  mid,
  light,
}: {
  cx: number;
  cy: number;
  r: number;
  c: string;
  mid: string;
  light: string;
}) {
  const petals = [0, 72, 144, 216, 288].map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const px = cx + Math.cos(rad) * r * 0.38;
    const py = cy + Math.sin(rad) * r * 0.38;
    return (
      <ellipse
        key={deg}
        cx={px}
        cy={py}
        rx={r * 0.55}
        ry={r * 0.38}
        transform={`rotate(${deg} ${px} ${py})`}
        fill={c}
        opacity="0.92"
      />
    );
  });
  return (
    <g>
      {petals}
      <circle cx={cx} cy={cy} r={r * 0.42} fill={mid} opacity="0.95" />
      <circle cx={cx} cy={cy} r={r * 0.22} fill={light} opacity="0.85" />
      <circle cx={cx - r * 0.08} cy={cy - r * 0.08} r={r * 0.1} fill="#fff" opacity="0.35" />
    </g>
  );
}

function Bud({ cx, cy, r, c }: { cx: number; cy: number; r: number; c: string }) {
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={r * 0.75} ry={r} fill={c} opacity="0.9" />
      <ellipse
        cx={cx}
        cy={cy - r * 0.15}
        rx={r * 0.4}
        ry={r * 0.55}
        fill={shade(c, 18)}
        opacity="0.7"
      />
    </g>
  );
}

function Leaf({
  cx,
  cy,
  rot,
  fill,
  deep,
  scale = 1,
}: {
  cx: number;
  cy: number;
  rot: number;
  fill: string;
  deep: string;
  scale?: number;
}) {
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rot}) scale(${scale})`}>
      <path
        d="M0 0 C12 -18 28 -22 40 -8 C28 4 14 10 0 0 Z"
        fill={fill}
        opacity="0.9"
      />
      <path
        d="M4 -2 C16 -14 28 -16 36 -8"
        stroke={deep}
        strokeWidth="1"
        fill="none"
        opacity="0.4"
      />
    </g>
  );
}

function shade(hex: string, amount: number) {
  const raw = hex.replace("#", "");
  if (raw.length !== 6) return hex;
  const num = Number.parseInt(raw, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

function mixToward(hex: string, toward: string, amount: number) {
  const a = hex.replace("#", "");
  const b = toward.replace("#", "");
  if (a.length !== 6 || b.length !== 6) return hex;
  const ar = (Number.parseInt(a, 16) >> 16) & 255;
  const ag = (Number.parseInt(a, 16) >> 8) & 255;
  const ab = Number.parseInt(a, 16) & 255;
  const br = (Number.parseInt(b, 16) >> 16) & 255;
  const bg = (Number.parseInt(b, 16) >> 8) & 255;
  const bb = Number.parseInt(b, 16) & 255;
  const r = Math.round(ar + (br - ar) * amount);
  const g = Math.round(ag + (bg - ag) * amount);
  const bl = Math.round(ab + (bb - ab) * amount);
  return `#${((r << 16) | (g << 8) | bl).toString(16).padStart(6, "0")}`;
}

"use client";

import type { ReactElement, ReactNode } from "react";

// Hand-built, dependency-free inline SVG diagrams for the science units.
// Everything is drawn inside a viewBox so the artwork scales with its container.

type Props = {
  id: string;
  className?: string;
};

const INK = "#334155";
const MUTED = "#64748b";
const BLUE = "#2563eb";
const GREEN = "#16a34a";
const AMBER = "#d97706";

function Label({
  x,
  y,
  children,
  anchor = "middle",
  size = 11,
  color = INK,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: "start" | "middle" | "end";
  size?: number;
  color?: string;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={size}
      fill={color}
      stroke="#ffffff"
      strokeWidth={2.6}
      paintOrder="stroke"
      className="pointer-events-none font-serif"
    >
      {children}
    </text>
  );
}

function Arrow({
  x1,
  y1,
  x2,
  y2,
  color = BLUE,
  width = 2,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color?: string;
  width?: number;
}) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = 7;
  const wing = 0.42;
  const a = angle + Math.PI - wing;
  const b = angle + Math.PI + wing;
  const points = [
    `${x2},${y2}`,
    `${x2 + head * Math.cos(a)},${y2 + head * Math.sin(a)}`,
    `${x2 + head * Math.cos(b)},${y2 + head * Math.sin(b)}`,
  ].join(" ");
  return (
    <g>
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
      />
      <polygon points={points} fill={color} />
    </g>
  );
}

function Bulb({ cx, cy }: { cx: number; cy: number }) {
  const r = 11;
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#fef9c3" stroke={INK} strokeWidth={1.6} />
      <line x1={cx - 6} y1={cy - 6} x2={cx + 6} y2={cy + 6} stroke={INK} strokeWidth={1.2} />
      <line x1={cx + 6} y1={cy - 6} x2={cx - 6} y2={cy + 6} stroke={INK} strokeWidth={1.2} />
    </g>
  );
}

function Battery({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <line x1={x + 12} y1={y - 14} x2={x + 12} y2={y + 2} stroke={INK} strokeWidth={2.6} />
      <line x1={x + 24} y1={y - 9} x2={x + 24} y2={y - 3} stroke={INK} strokeWidth={2.6} />
      <Label x={x + 18} y={y + 18} size={9}>
        電池
      </Label>
    </g>
  );
}

/** One moon disc; `lit` is the illuminated fraction (0 = new, 1 = full). */
function MoonPhase({
  cx,
  cy,
  r,
  lit,
  mirror,
  name,
}: {
  cx: number;
  cy: number;
  r: number;
  lit: number;
  mirror?: boolean;
  name: string;
}) {
  const a = Math.abs(r * Math.cos(Math.PI * lit));
  const arc = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${a} ${r} 0 0 ${
    lit < 0.5 ? 0 : 1
  } ${cx} ${cy - r} Z`;
  return (
    <g>
      <g transform={mirror ? `translate(${2 * cx} 0) scale(-1 1)` : undefined}>
        <circle cx={cx} cy={cy} r={r} fill="#334155" stroke={MUTED} strokeWidth={1} />
        {lit > 0 && <path d={arc} fill="#fcd34d" />}
      </g>
      <Label x={cx} y={cy + r + 14} size={9}>
        {name}
      </Label>
    </g>
  );
}

function Flower() {
  const petals = [0, 72, 144, 216, 288];
  return (
    <svg viewBox="0 0 400 240" role="img" aria-label="花のつくり" className="block h-auto w-full">
      <ellipse cx={170} cy={200} rx={27} ry={11} transform="rotate(-25 170 200)" fill="#bbf7d0" stroke={GREEN} strokeWidth={1.5} />
      <ellipse cx={231} cy={198} rx={27} ry={11} transform="rotate(25 231 198)" fill="#bbf7d0" stroke={GREEN} strokeWidth={1.5} />
      <line x1={200} y1={140} x2={200} y2={225} stroke={GREEN} strokeWidth={6} strokeLinecap="round" />

      {petals.map((angle) => (
        <ellipse
          key={angle}
          cx={200}
          cy={52}
          rx={16}
          ry={30}
          transform={`rotate(${angle} 200 90)`}
          fill="#fbcfe8"
          stroke="#db2777"
          strokeWidth={1.5}
        />
      ))}

      {/* stamens with pollen */}
      <line x1={195} y1={96} x2={166} y2={60} stroke={AMBER} strokeWidth={2} />
      <ellipse cx={164} cy={56} rx={6} ry={4} fill="#fbbf24" stroke={AMBER} strokeWidth={1} />
      <line x1={206} y1={96} x2={235} y2={60} stroke={AMBER} strokeWidth={2} />
      <ellipse cx={237} cy={56} rx={6} ry={4} fill="#fbbf24" stroke={AMBER} strokeWidth={1} />

      {/* pistil and ovary */}
      <line x1={200} y1={88} x2={200} y2={138} stroke={GREEN} strokeWidth={3} />
      <circle cx={200} cy={86} r={5} fill="#86efac" stroke={GREEN} strokeWidth={1.5} />
      <ellipse cx={200} cy={145} rx={15} ry={12} fill="#fde68a" stroke={AMBER} strokeWidth={1.5} />

      <line x1={234} y1={50} x2={304} y2={42} stroke={MUTED} strokeWidth={1} />
      <Label x={310} y={42} anchor="start">花びら</Label>
      <line x1={160} y1={56} x2={120} y2={42} stroke={MUTED} strokeWidth={1} />
      <Label x={114} y={42} anchor="end">おしべ（花粉）</Label>
      <line x1={205} y1={108} x2={300} y2={108} stroke={MUTED} strokeWidth={1} />
      <Label x={306} y={112} anchor="start">めしべ</Label>
      <line x1={215} y1={148} x2={286} y2={162} stroke={MUTED} strokeWidth={1} />
      <Label x={292} y={166} anchor="start">子房</Label>
    </svg>
  );
}

const PHASES = [
  { name: "新月", lit: 0, mirror: false },
  { name: "三日月", lit: 0.25, mirror: false },
  { name: "上弦", lit: 0.5, mirror: false },
  { name: "十三夜", lit: 0.75, mirror: false },
  { name: "満月", lit: 1, mirror: false },
  { name: "十三夜", lit: 0.75, mirror: true },
  { name: "下弦", lit: 0.5, mirror: true },
  { name: "有明月", lit: 0.25, mirror: true },
];

function Moon() {
  return (
    <svg viewBox="0 0 400 195" role="img" aria-label="月の満ち欠け" className="block h-auto w-full">
      {/* Sun -> Earth -> Moon */}
      <circle cx={55} cy={46} r={20} fill="#fde68a" stroke={AMBER} strokeWidth={1.5} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <line
            key={deg}
            x1={55 + 24 * Math.cos(rad)}
            y1={46 + 24 * Math.sin(rad)}
            x2={55 + 30 * Math.cos(rad)}
            y2={46 + 30 * Math.sin(rad)}
            stroke={AMBER}
            strokeWidth={1.5}
          />
        );
      })}
      <Label x={55} y={84}>太陽</Label>
      <Arrow x1={88} y1={46} x2={175} y2={46} />
      <circle cx={200} cy={46} r={14} fill="#93c5fd" stroke={BLUE} strokeWidth={1.5} />
      <Label x={200} y={84}>地球</Label>
      <Arrow x1={222} y1={46} x2={330} y2={46} />
      <circle cx={350} cy={46} r={9} fill="#cbd5e1" stroke={MUTED} strokeWidth={1.5} />
      <Label x={350} y={84}>月</Label>

      <line x1={20} y1={100} x2={380} y2={100} stroke="#e2e8f0" strokeWidth={1} />

      {/* Eight phases: new -> full -> new */}
      {PHASES.map((phase, i) => (
        <MoonPhase
          key={i}
          cx={38 + i * 46}
          cy={140}
          r={14}
          lit={phase.lit}
          mirror={phase.mirror}
          name={phase.name}
        />
      ))}
    </svg>
  );
}

function Combustion() {
  return (
    <svg viewBox="0 0 400 220" role="img" aria-label="燃焼と気体" className="block h-auto w-full">
      <Label x={55} y={30} size={13} color={BLUE}>酸素</Label>
      <Arrow x1={95} y1={25} x2={155} y2={25} />
      <Label x={200} y={30} size={13} color="#ea580c">燃焼</Label>
      <Arrow x1={245} y1={25} x2={305} y2={25} />
      <Label x={355} y={30} size={13} color={BLUE}>二酸化炭素</Label>

      {/* glass jar */}
      <path
        d="M 130 190 L 130 74 Q 130 64 140 64 L 260 64 Q 270 64 270 74 L 270 190 Z"
        fill="#f8fafc"
        stroke={MUTED}
        strokeWidth={2}
      />
      <ellipse cx={200} cy={64} rx={70} ry={7} fill="#e2e8f0" stroke={MUTED} strokeWidth={1.5} />

      {/* oxygen and carbon-dioxide particles */}
      {[
        [152, 100],
        [162, 122],
        [146, 142],
      ].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={5} fill="#bfdbfe" stroke={BLUE} strokeWidth={1} />
          <circle cx={x + 4} cy={y + 4} r={2.5} fill="#bfdbfe" stroke={BLUE} strokeWidth={0.8} />
        </g>
      ))}
      {[
        [248, 100],
        [256, 124],
        [242, 142],
      ].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={4.5} fill="#cbd5e1" stroke={MUTED} strokeWidth={1} />
          <circle cx={x} cy={y} r={2} fill="#94a3b8" />
        </g>
      ))}

      {/* candle */}
      <rect x={186} y={126} width={28} height={62} rx={2} fill="#fef3c7" stroke={AMBER} strokeWidth={1.5} />
      <line x1={200} y1={126} x2={200} y2={114} stroke={INK} strokeWidth={2} />
      <path d="M 200 78 C 214 100 208 114 200 116 C 192 114 186 100 200 78 Z" fill="#f97316" stroke="#c2410c" strokeWidth={1} />
      <path d="M 200 94 C 206 105 204 112 200 113 C 196 112 194 105 200 94 Z" fill="#fde68a" />
      <Label x={200} y={208} size={10}>ロウソク</Label>
    </svg>
  );
}

function Circuit() {
  const seriesWire = "M 40 180 L 40 80 L 180 80 L 180 180";
  return (
    <svg viewBox="0 0 460 230" role="img" aria-label="直列と並列の回路" className="block h-auto w-full">
      {/* series */}
      <Label x={110} y={22} size={13} color={BLUE}>直列</Label>
      <path d={seriesWire} fill="none" stroke={INK} strokeWidth={2} />
      <Bulb cx={85} cy={80} />
      <Bulb cx={140} cy={80} />
      <path d="M 40 180 L 100 180 M 112 180 L 180 180" fill="none" stroke={INK} strokeWidth={2} />
      <Battery x={88} y={180} />

      <line x1={225} y1={30} x2={225} y2={210} stroke="#e2e8f0" strokeWidth={1} />

      {/* parallel */}
      <Label x={345} y={22} size={13} color={BLUE}>並列</Label>
      <path d="M 275 100 L 275 200 L 335 200 M 347 200 L 415 200 L 415 100" fill="none" stroke={INK} strokeWidth={2} />
      <line x1={275} y1={100} x2={415} y2={100} stroke={INK} strokeWidth={2} />
      <line x1={275} y1={150} x2={415} y2={150} stroke={INK} strokeWidth={2} />
      <circle cx={275} cy={150} r={3} fill={INK} />
      <circle cx={415} cy={150} r={3} fill={INK} />
      <Bulb cx={345} cy={100} />
      <Bulb cx={345} cy={150} />
      <Battery x={323} y={200} />
      <Label x={345} y={182} size={9}>分岐</Label>
    </svg>
  );
}

function Lever() {
  return (
    <svg viewBox="0 0 400 230" role="img" aria-label="てこのしくみ" className="block h-auto w-full">
      {/* ruler */}
      <line x1={60} y1={90} x2={340} y2={160} stroke="#d6b98c" strokeWidth={10} strokeLinecap="round" />
      {[90, 140, 190, 240, 290].map((x) => (
        <line
          key={x}
          x1={x}
          y1={90 + (x - 60) * (70 / 280) - 5}
          x2={x}
          y2={90 + (x - 60) * (70 / 280) + 5}
          stroke="#92400e"
          strokeWidth={1}
        />
      ))}

      {/* fulcrum */}
      <polygon points="205,150 189,182 221,182" fill="#fcd34d" stroke={AMBER} strokeWidth={1.5} />
      <Label x={205} y={199}>支点</Label>

      {/* effort and load */}
      <Arrow x1={60} y1={48} x2={60} y2={84} color="#dc2626" />
      <Label x={50} y={40} anchor="start" color="#dc2626">力点</Label>
      <rect x={320} y={132} width={34} height={28} rx={2} fill="#94a3b8" stroke={INK} strokeWidth={1.5} />
      <Label x={337} y={124}>作用点</Label>

      {/* arm lengths */}
      <line x1={60} y1={90} x2={60} y2={208} stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
      <line x1={205} y1={150} x2={205} y2={208} stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
      <line x1={337} y1={152} x2={337} y2={208} stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
      <Arrow x1={200} y1={200} x2={70} y2={200} color={BLUE} width={1.5} />
      <Arrow x1={210} y1={200} x2={325} y2={200} color={BLUE} width={1.5} />
      <Label x={132} y={220} size={9}>力の腕</Label>
      <Label x={268} y={220} size={9}>重りの腕</Label>
    </svg>
  );
}

function Strata() {
  const bands = [
    { points: "40,50 330,58 330,84 40,76", fill: "#fde68a" },
    { points: "40,76 330,84 330,110 40,102", fill: "#fcd34d" },
    { points: "40,102 330,110 330,138 40,130", fill: "#dcb27c" },
    { points: "40,130 330,138 330,166 40,158", fill: "#b9895b" },
    { points: "40,158 330,166 330,194 40,186", fill: "#936640" },
  ];
  return (
    <svg viewBox="0 0 420 220" role="img" aria-label="地層と化石" className="block h-auto w-full">
      {bands.map((band, i) => (
        <polygon key={i} points={band.points} fill={band.fill} stroke="#78350f" strokeWidth={1} />
      ))}

      {/* fossil in a lower layer */}
      <circle cx={150} cy={147} r={10} fill="#fef3c7" stroke="#78350f" strokeWidth={1.5} />
      <path
        d="M 150 147 q 5 -5 0 -8 q -8 -3 -10 5 q -2 10 9 13 q 13 2 16 -10"
        fill="none"
        stroke="#92400e"
        strokeWidth={1.6}
      />
      <line x1={138} y1={147} x2={100} y2={147} stroke={MUTED} strokeWidth={1} />
      <Label x={94} y={151} anchor="end">化石</Label>

      {/* age direction */}
      <Label x={375} y={48} size={10}>新しい→</Label>
      <Arrow x1={375} y1={96} x2={375} y2={58} color={BLUE} />
      <Arrow x1={375} y1={132} x2={375} y2={170} color={AMBER} />
      <Label x={375} y={190} size={10}>古い→</Label>
    </svg>
  );
}

const DIAGRAMS: Record<string, () => ReactElement> = {
  flower: Flower,
  moon: Moon,
  combustion: Combustion,
  circuit: Circuit,
  lever: Lever,
  strata: Strata,
};

export default function ScienceDiagram({ id, className }: Props) {
  const Diagram = DIAGRAMS[id];
  if (!Diagram) return null;
  return (
    <div className={className ?? ""}>
      <Diagram />
    </div>
  );
}

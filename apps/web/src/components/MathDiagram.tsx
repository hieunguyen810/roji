"use client";

import type { ReactElement, ReactNode } from "react";

// Hand-built, dependency-free inline SVG diagrams for the math units.
// Everything is drawn inside a viewBox so the artwork scales with its container.

type Props = {
  id: string;
  className?: string;
};

const INK = "#334155";
const MUTED = "#64748b";
const AMBER = "#d97706";
const BLUE = "#2563eb";
const VIOLET = "#7c3aed";
const ROSE = "#dc2626";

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

/** A bar split into sixths; `filled` cells are shaded. */
function BarRow({
  y,
  filled,
  left,
  right,
}: {
  y: number;
  filled: number;
  left: string;
  right: string;
}) {
  const x = 90;
  const cell = 44;
  const h = 26;
  return (
    <g>
      <Label x={30} y={y + h - 5} anchor="start" size={13}>
        {left}
      </Label>
      {Array.from({ length: 6 }, (_, i) => (
        <rect
          key={i}
          x={x + i * cell}
          y={y}
          width={cell}
          height={h}
          fill={i < filled ? "#fcd34d" : "#ffffff"}
          stroke={INK}
          strokeWidth={1.2}
        />
      ))}
      <Label x={x + 6 * cell + 8} y={y + h - 5} anchor="start" size={12} color={AMBER}>
        {right}
      </Label>
    </g>
  );
}

function Fraction() {
  return (
    <svg viewBox="0 0 460 245" role="img" aria-label="分数の通分とたし算" className="block h-auto w-full">
      <Label x={230} y={16} size={12} color={AMBER}>
        分母を6にそろえてみよう
      </Label>
      <BarRow y={26} filled={3} left="1/2" right="= 3/6" />
      <Label x={62} y={107} size={15} color={INK}>
        ＋
      </Label>
      <BarRow y={86} filled={2} left="1/3" right="= 2/6" />
      <line x1={20} y1={130} x2={440} y2={130} stroke="#e2e8f0" strokeWidth={1} />
      <BarRow y={146} filled={5} left="答え" right="= 5/6" />
      <Label x={230} y={206} size={11} color={MUTED}>
        分子だけを足す：3 ＋ 2 ＝ 5
      </Label>
      <Label x={230} y={230} size={10} color={AMBER}>
        1/2 ＋ 1/3 ＝ 3/6 ＋ 2/6 ＝ 5/6
      </Label>
    </svg>
  );
}

function Area() {
  return (
    <svg viewBox="0 0 460 250" role="img" aria-label="平行四辺形を長方形に並べ替える" className="block h-auto w-full">
      {/* original parallelogram with the left triangle marked for cutting */}
      <Label x={130} y={52} size={12} color={INK}>
        平行四辺形
      </Label>
      <polygon points="50,170 150,170 210,70 110,70" fill="#fffbeb" stroke={INK} strokeWidth={2} />
      <polygon points="50,170 110,70 110,170" fill="#fde68a" stroke={AMBER} strokeWidth={1.2} />
      <line x1={110} y1={70} x2={110} y2={170} stroke={AMBER} strokeWidth={1.6} strokeDasharray="5 3" />
      <Label x={80} y={130} size={10} color={AMBER}>
        切り取り
      </Label>

      <Arrow x1={225} y1={120} x2={265} y2={120} />
      <Label x={245} y={105} size={9} color={BLUE}>
        並べ替え
      </Label>

      {/* rearranged rectangle */}
      <Label x={330} y={52} size={12} color={INK}>
        長方形
      </Label>
      <rect x={280} y={70} width={100} height={100} fill="#fffbeb" stroke={INK} strokeWidth={2} />
      <polygon points="320,170 380,170 380,70" fill="#fde68a" stroke={AMBER} strokeWidth={1.2} />
      <line x1={320} y1={170} x2={380} y2={70} stroke={AMBER} strokeWidth={1.6} strokeDasharray="5 3" />

      {/* base and height dimensions */}
      <line x1={280} y1={190} x2={380} y2={190} stroke={BLUE} strokeWidth={1.5} />
      <line x1={280} y1={185} x2={280} y2={195} stroke={BLUE} strokeWidth={1.5} />
      <line x1={380} y1={185} x2={380} y2={195} stroke={BLUE} strokeWidth={1.5} />
      <Label x={330} y={207} size={10} color={BLUE}>
        底辺
      </Label>
      <line x1={262} y1={70} x2={262} y2={170} stroke={BLUE} strokeWidth={1.5} />
      <line x1={257} y1={70} x2={267} y2={70} stroke={BLUE} strokeWidth={1.5} />
      <line x1={257} y1={170} x2={267} y2={170} stroke={BLUE} strokeWidth={1.5} />
      <Label x={250} y={120} anchor="end" size={10} color={BLUE}>
        高さ
      </Label>

      <Label x={230} y={238} size={10} color={AMBER}>
        面積 ＝ 底辺 × 高さ
      </Label>
    </svg>
  );
}

function Volume() {
  return (
    <svg viewBox="0 0 440 270" role="img" aria-label="直方体の体積と単位立方体" className="block h-auto w-full">
      {/* top and right faces */}
      <polygon points="140,100 195,65 335,65 280,100" fill="#fef9c3" stroke={INK} strokeWidth={1.6} />
      <polygon points="280,100 335,65 335,135 280,170" fill="#fde68a" stroke={INK} strokeWidth={1.6} />
      {/* front face with unit cubes */}
      <rect x={140} y={100} width={140} height={70} fill="#fffbeb" stroke={INK} strokeWidth={2} />
      {[1, 2].map((i) => (
        <line
          key={`v${i}`}
          x1={140 + (140 / 3) * i}
          y1={100}
          x2={140 + (140 / 3) * i}
          y2={170}
          stroke={INK}
          strokeWidth={1}
        />
      ))}
      {[1].map((i) => (
        <line
          key={`h${i}`}
          x1={140}
          y1={100 + 35 * i}
          x2={280}
          y2={100 + 35 * i}
          stroke={INK}
          strokeWidth={1}
        />
      ))}

      {/* depth (たて) */}
      <Arrow x1={292} y1={182} x2={347} y2={147} color={AMBER} />
      <Label x={356} y={180} anchor="start" size={10} color={AMBER}>
        たて
      </Label>
      {/* width (よこ) */}
      <line x1={140} y1={195} x2={280} y2={195} stroke={BLUE} strokeWidth={1.5} />
      <line x1={140} y1={190} x2={140} y2={200} stroke={BLUE} strokeWidth={1.5} />
      <line x1={280} y1={190} x2={280} y2={200} stroke={BLUE} strokeWidth={1.5} />
      <Label x={210} y={214} size={10} color={BLUE}>
        よこ
      </Label>
      {/* height (高さ) */}
      <line x1={122} y1={100} x2={122} y2={170} stroke={BLUE} strokeWidth={1.5} />
      <line x1={117} y1={100} x2={127} y2={100} stroke={BLUE} strokeWidth={1.5} />
      <line x1={117} y1={170} x2={127} y2={170} stroke={BLUE} strokeWidth={1.5} />
      <Label x={110} y={138} anchor="end" size={10} color={BLUE}>
        高さ
      </Label>

      <Label x={220} y={242} size={11} color={MUTED}>
        1cm立方の個数 ＝ たて × よこ × 高さ
      </Label>
      <Label x={220} y={262} size={10} color={AMBER}>
        体積の単位は cm³
      </Label>
    </svg>
  );
}

function Circle() {
  return (
    <svg viewBox="0 0 440 250" role="img" aria-label="円の中心・半径・直径と円周" className="block h-auto w-full">
      <circle cx={170} cy={120} r={90} fill="none" stroke="#f59e0b" strokeWidth={1} strokeDasharray="3 4" />
      <circle cx={170} cy={120} r={85} fill="#fffbeb" stroke={AMBER} strokeWidth={2.5} />

      {/* diameter */}
      <line x1={85} y1={120} x2={255} y2={120} stroke={MUTED} strokeWidth={1.4} strokeDasharray="5 3" />
      <Label x={170} y={150} size={11} color={MUTED}>
        直径 2r
      </Label>
      {/* radius */}
      <line x1={170} y1={120} x2={255} y2={120} stroke={BLUE} strokeWidth={3} />
      <circle cx={255} cy={120} r={3.5} fill={BLUE} />
      <Label x={214} y={110} size={11} color={BLUE}>
        半径 r
      </Label>
      {/* centre */}
      <circle cx={170} cy={120} r={4} fill={INK} />
      <line x1={152} y1={105} x2={167} y2={116} stroke={MUTED} strokeWidth={1} />
      <Label x={148} y={102} anchor="end" size={11}>
        中心
      </Label>
      {/* circumference */}
      <line x1={228} y1={58} x2={298} y2={30} stroke={MUTED} strokeWidth={1} />
      <Label x={304} y={32} anchor="start" size={11} color={AMBER}>
        円周（一周）
      </Label>

      <Label x={220} y={222} size={11} color={MUTED}>
        円周 ＝ 直径 × 3.14
      </Label>
      <Label x={220} y={242} size={10} color={AMBER}>
        面積 ＝ r × r × 3.14
      </Label>
    </svg>
  );
}

function Proportion() {
  return (
    <svg viewBox="0 0 460 250" role="img" aria-label="比例と反比例のグラフ" className="block h-auto w-full">
      <line x1={235} y1={20} x2={235} y2={225} stroke="#e2e8f0" strokeWidth={1} />

      {/* direct proportion */}
      <Label x={130} y={30} size={13} color={BLUE}>
        比例
      </Label>
      <Arrow x1={60} y1={190} x2={205} y2={190} color={MUTED} width={1.4} />
      <Arrow x1={60} y1={190} x2={60} y2={45} color={MUTED} width={1.4} />
      <Label x={210} y={194} anchor="start" size={10} color={MUTED}>
        x
      </Label>
      <Label x={54} y={42} anchor="end" size={10} color={MUTED}>
        y
      </Label>
      <line x1={60} y1={190} x2={185} y2={65} stroke={BLUE} strokeWidth={3} strokeLinecap="round" />
      {[110, 155].map((x) => (
        <circle key={x} cx={x} cy={250 - x} r={3.5} fill={BLUE} />
      ))}
      <Label x={130} y={215} size={9} color={MUTED}>
        y ＝ kx（原点を通る直線）
      </Label>

      {/* inverse proportion */}
      <Label x={345} y={30} size={13} color={VIOLET}>
        反比例
      </Label>
      <Arrow x1={270} y1={190} x2={415} y2={190} color={MUTED} width={1.4} />
      <Arrow x1={270} y1={190} x2={270} y2={45} color={MUTED} width={1.4} />
      <Label x={420} y={194} anchor="start" size={10} color={MUTED}>
        x
      </Label>
      <Label x={264} y={42} anchor="end" size={10} color={MUTED}>
        y
      </Label>
      <path
        d="M 283 100 C 291 132 300 152 312 160 C 330 172 360 179 408 182"
        fill="none"
        stroke={VIOLET}
        strokeWidth={3}
        strokeLinecap="round"
      />
      <Label x={345} y={215} size={9} color={MUTED}>
        y ＝ k/x（軸に近づく曲線）
      </Label>
    </svg>
  );
}

function Balance() {
  return (
    <svg viewBox="0 0 440 260" role="img" aria-label="方程式 x + 3 = 8 のてんびん" className="block h-auto w-full">
      <Label x={220} y={28} size={14} color={INK}>
        x ＋ 3 ＝ 8
      </Label>

      {/* subtract 3 from both sides */}
      <Arrow x1={80} y1={48} x2={80} y2={86} color={ROSE} />
      <Label x={92} y={70} anchor="start" size={11} color={ROSE}>
        −3
      </Label>
      <Arrow x1={360} y1={48} x2={360} y2={86} color={ROSE} />
      <Label x={372} y={70} anchor="start" size={11} color={ROSE}>
        −3
      </Label>

      {/* beam and fulcrum */}
      <line x1={60} y1={110} x2={380} y2={110} stroke={INK} strokeWidth={5} strokeLinecap="round" />
      <line x1={220} y1={110} x2={220} y2={152} stroke={INK} strokeWidth={4} />
      <polygon points="220,152 196,200 244,200" fill="#fcd34d" stroke={AMBER} strokeWidth={1.5} />
      <circle cx={220} cy={110} r={5} fill="#fcd34d" stroke={INK} strokeWidth={1.5} />

      {/* left pan: x + 3 */}
      <line x1={80} y1={110} x2={80} y2={150} stroke={MUTED} strokeWidth={1.5} />
      <path d="M 45 150 Q 80 180 115 150 Z" fill="#fef9c3" stroke={INK} strokeWidth={1.8} />
      <rect x={50} y={138} width={24} height={20} fill="#ffffff" stroke={INK} strokeWidth={1.2} />
      <Label x={62} y={153} size={11} color={INK}>
        x
      </Label>
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={82 + i * 10}
          y={144}
          width={9}
          height={9}
          fill="#fcd34d"
          stroke={AMBER}
          strokeWidth={1}
        />
      ))}
      <Label x={80} y={205} size={11} color={INK}>
        x ＋ 3
      </Label>

      {/* right pan: 8 */}
      <line x1={360} y1={110} x2={360} y2={150} stroke={MUTED} strokeWidth={1.5} />
      <path d="M 325 150 Q 360 180 395 150 Z" fill="#fef9c3" stroke={INK} strokeWidth={1.8} />
      <Label x={360} y={153} size={13} color={INK}>
        8
      </Label>
      <Label x={360} y={205} size={11} color={INK}>
        8
      </Label>

      <Label x={220} y={240} size={11} color="#15803d">
        両辺から3を引く → x ＝ 5
      </Label>
    </svg>
  );
}

const DIAGRAMS: Record<string, () => ReactElement> = {
  fraction: Fraction,
  area: Area,
  volume: Volume,
  circle: Circle,
  proportion: Proportion,
  balance: Balance,
};

export default function MathDiagram({ id, className }: Props) {
  const Diagram = DIAGRAMS[id];
  if (!Diagram) return null;
  return (
    <div className={className ?? ""}>
      <Diagram />
    </div>
  );
}

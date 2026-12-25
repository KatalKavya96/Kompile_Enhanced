import { useId } from "react";
import { Award } from "lucide-react";
import { milestoneColor } from "../../lib/milestoneColor";
import "./milestones.css";

// One emblem per milestone, drawn on a 120 x 120 grid. Each level has its own
// element, outline and wings, so the level reads without relying on colour.
// `metal` runs light to dark across the frame; `field` fills the middle.
// `crop` trims the empty edge when the badge is small.
const EMBLEMS = {
  1: {
    metal: ["#c9ffe4", "#3ecf92", "#0b7a4e"],
    field: ["#12734c", "#04291b"],
    glyph: ["#eafff4", "#5fe3a8"],
    frame: "M60 16 L96 36 V80 L60 104 L24 80 V36 Z",
    wings: [],
    crop: "8 8 104 104",
    Element: () => (
      <g>
        <path d="M60 84 C38 76 37 50 60 34 C83 50 82 76 60 84 Z" />
        <path className="ms-ink" d="M60 90 V48 M60 62 L49 54 M60 62 L71 54 M60 74 L48 66 M60 74 L72 66" />
      </g>
    ),
  },
  2: {
    metal: ["#d8faff", "#36bfe0", "#0b5c86"],
    field: ["#0e5f8c", "#041f38"],
    glyph: ["#f0fdff", "#5fd6f2"],
    frame: "M60 12 C72 20 84 23 98 23 V60 C98 84 80 99 60 108 C40 99 22 84 22 60 V23 C36 23 48 20 60 12 Z",
    crop: "4 4 112 112",
    wings: ["M25 58 L8 50 L13 66 L25 76 Z"],
    Element: () => (
      <>
        <g>
          <path d="M34 72 C34 48 50 34 68 38 C80 41 85 52 78 60 C74 65 66 63 67 56 C56 54 51 64 58 72 C64 79 76 78 86 72 C82 84 72 90 60 90 C46 90 34 84 34 72 Z" />
        </g>
        <circle cx="44" cy="38" r="3.4" />
        <circle cx="84" cy="42" r="2.6" />
      </>
    ),
  },
  3: {
    metal: ["#f1e4ff", "#a883ff", "#4a1fa8"],
    field: ["#4c23a8", "#16063e"],
    glyph: ["#ffffff", "#cdb4ff"],
    frame: "M60 8 L82 24 L100 26 L94 62 L82 88 L60 110 L38 88 L26 62 L20 26 L38 24 Z",
    crop: "0 0 120 120",
    wings: ["M27 40 L2 22 L9 46 L28 58 Z", "M28 60 L8 52 L16 72 L34 82 Z"],
    Element: () => <path d="M69 26 L42 62 H57 L49 92 L79 53 H63 Z" />,
  },
  4: {
    metal: ["#fff6cf", "#ffc53d", "#a85a00"],
    field: ["#9a4d00", "#3a1700"],
    glyph: ["#fffbe6", "#ffcf57"],
    frame: "M60 10 L74 22 L92 20 L94 40 L104 56 L94 74 L88 92 L70 96 L60 110 L50 96 L32 92 L26 74 L16 56 L26 40 L28 20 L46 22 Z",
    crop: "-2 0 124 124",
    wings: ["M26 34 L0 12 L4 40 L24 52 Z", "M22 52 L0 44 L7 64 L26 72 Z", "M28 74 L10 70 L18 86 L36 92 Z"],
    rays: true,
    Element: () => (
      <>
        <g>
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d="M60 28 L65 42 H55 Z" transform={`rotate(${i * 45} 60 57)`} />
          ))}
        </g>
        <circle cx="60" cy="57" r="13" />
      </>
    ),
  },
  5: {
    metal: ["#ffe9c2", "#ff6a3d", "#8f0f1e"],
    field: ["#a01224", "#2b0209"],
    glyph: ["#fff3b8", "#ff9a3c"],
    frame: "M60 18 L76 24 L96 18 L102 46 L94 76 L78 94 L60 112 L42 94 L26 76 L18 46 L24 18 L44 24 Z",
    crop: "-8 -12 136 128",
    wings: ["M24 32 L-4 2 L-1 34 L22 48 Z", "M20 48 L-6 34 L1 58 L24 68 Z", "M25 68 L1 62 L11 80 L33 86 Z"],
    rays: true,
    crown: "M40 20 L36 -1 L49 8 L60 -8 L71 8 L84 -1 L80 20 L60 26 Z",
    Element: () => (
      <>
        <path d="M60 92 C40 92 34 76 40 62 C43 55 48 52 48 42 C56 46 58 52 58 58 C64 50 64 40 60 30 C76 38 88 56 82 74 C79 86 71 92 60 92 Z" />
        <path className="ms-core" d="M60 90 C50 90 47 80 52 73 C55 69 59 67 59 60 C67 65 73 74 70 82 C68 88 65 90 60 90 Z" />
      </>
    ),
  },
};

const BOX = "-8 -10 136 136";
const INSET = "translate(60 59) scale(0.8) translate(-60 -59)"; // the middle, inside the metal edge

// `size` is the height in pixels. Small badges leave out what would blur and
// stay still, because the name beside them already moves. `locked` shows a
// milestone that isn't earned yet and `still` stops its
// animation.
export default function MilestoneBadge({ level, size = 24, label, locked = false, still = false, className = "" }) {
  const id = useId();
  const title = `${label || `Milestone ${level}`}${locked ? " (not earned yet)" : ""}`;
  const emblem = EMBLEMS[level];
  // An admin can add levels beyond the drawn ones.
  if (!emblem) {
    return <Award size={size} role="img" aria-label={title} className={`shrink-0 ${className}`} style={{ color: milestoneColor(level) }} />;
  }

  const { metal, field, glyph, frame, crop, wings, rays, crown, Element } = emblem;
  const large = size >= 48;
  const url = (name) => `url(#${id}-${name})`;
  const gradient = (name, stops, across) => (
    <linearGradient id={`${id}-${name}`} x1="0" y1="0" x2={across ? 1 : 0} y2="1">
      {stops.map((color, i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={color} />)}
    </linearGradient>
  );

  const winged = [1, -1].map((side) => (
    <g key={side} transform={side === 1 ? undefined : "translate(120 0) scale(-1 1)"}>
      {wings.map((d) => <path key={d} d={d} fill={url("metal")} stroke={metal[2]} strokeWidth="2" strokeLinejoin="round" />)}
    </g>
  ));
  const parts = {
    rays: rays && large && (
      <g fill={metal[1]} opacity="0.28">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M60 -8 L64 58 H56 Z" transform={`rotate(${i * 30} 60 58)`} />
        ))}
      </g>
    ),
    shield: (
      <>
        <defs>
          {gradient("metal", metal, true)}
          {gradient("field", field)}
          {gradient("glyph", glyph)}
          <clipPath id={`${id}-right`}><rect x="60" y="-10" width="70" height="140" /></clipPath>
        </defs>
        {winged}
        {crown && <path d={crown} fill={url("metal")} stroke={metal[2]} strokeWidth="2" strokeLinejoin="round" />}
        <path d={frame} fill={url("metal")} stroke={metal[2]} strokeWidth="2.5" strokeLinejoin="round" />
        <path d={frame} clipPath={url("right")} fill="#000" opacity="0.2" />
        <path d={frame} transform={INSET} fill={url("field")} stroke={metal[2]} strokeWidth="2.5" strokeLinejoin="round" />
      </>
    ),
    glyph: <g transform={INSET} fill={url("glyph")}><Element /></g>,
    shine: <path d={frame} fill="none" stroke="#fff" strokeWidth="6" strokeLinejoin="round" transform="translate(60 59) scale(0.9) translate(-60 -59)" />,
    plate: large && (
      <>
        <path d="M40 97 H80 L87 107 L80 117 H40 L33 107 Z" fill={field[1]} stroke={url("metal")} strokeWidth="3" strokeLinejoin="round" />
        <text x="60" y="112.5" textAnchor="middle" fontSize="15" fontWeight="800" fill={glyph[0]}>M{level}</text>
      </>
    ),
  };

  if (!large || locked || still) {
    return (
      <svg
        viewBox={large ? BOX : crop}
        width={size}
        height={size}
        role="img"
        aria-label={title}
        className={`ms-badge shrink-0 ${locked ? "ms-locked" : ""} ${className}`}
      >
        <title>{title}</title>
        {parts.rays}{parts.shield}{parts.glyph}{parts.plate}
      </svg>
    );
  }
  // Each moving part is its own layer, because the graphics chip can move a
  // whole layer by itself but not one shape inside a drawing.
  return (
    <span
      role="img"
      aria-label={title}
      title={title}
      data-level={level}
      className={`ms-live relative inline-block shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      {Object.entries(parts).map(([part, drawing]) => drawing && (
        <svg key={part} viewBox={BOX} aria-hidden="true" className={`ms-badge ms-${part} absolute inset-0 size-full`}>{drawing}</svg>
      ))}
    </span>
  );
}

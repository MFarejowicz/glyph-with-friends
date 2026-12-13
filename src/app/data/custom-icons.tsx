import { useId } from "react";
import { IconBaseProps } from "react-icons";

// Shapes the icon sets don't have, drawn to sit alongside them: a 256-unit box,
// filled with currentColor, edges shown as gaps (like phosphor's filled icons).

type ShapeProps = IconBaseProps & { children: React.ReactNode };
function Shape({ size = "1em", children, ...props }: ShapeProps) {
  return (
    <svg viewBox="0 0 256 256" fill="currentColor" width={size} height={size} {...props}>
      {children}
    </svg>
  );
}

// "spiral": phosphor's bold spiral cut out of the rounded square its plus, wave and
// zigzag use, since phosphor has no boxed spiral
export function BoxedSpiral(props: IconBaseProps) {
  const mask = useId();
  return (
    <Shape {...props}>
      <mask id={mask}>
        <rect width="256" height="256" fill="white" />
        <path
          fill="black"
          transform="translate(128 138) scale(0.66) translate(-132 -138)"
          d="M250,138a12,12,0,0,1-24,0,94.11,94.11,0,0,0-94-94,84.09,84.09,0,0,0-84,84,74.09,74.09,0,0,0,74,74,64.07,64.07,0,0,0,64-64,54.06,54.06,0,0,0-54-54,44.05,44.05,0,0,0-44,44,34,34,0,0,0,34,34,24,24,0,0,0,24-24,14,14,0,0,0-14-14,4,4,0,0,0-2.82,1.17A12,12,0,0,1,124,148a20,20,0,0,1-20-20,28,28,0,0,1,28-28,38,38,0,0,1,38,38,48.05,48.05,0,0,1-48,48,58.07,58.07,0,0,1-58-58,68.07,68.07,0,0,1,68-68,78.09,78.09,0,0,1,78,78,88.1,88.1,0,0,1-88,88,98.11,98.11,0,0,1-98-98A108.12,108.12,0,0,1,132,20,118.13,118.13,0,0,1,250,138Z"
        />
      </mask>
      <path
        d="M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32Z"
        mask={`url(#${mask})`}
      />
    </Shape>
  );
}

// "hollow": a cube, square face forward, with a round hole pierced through it, drawn
// in tabler's style (24-unit box, 2-unit round strokes, no fill)
export function CubeWithHole({ size = "1em", ...props }: IconBaseProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      width={size}
      height={size}
      {...props}
    >
      {/* front face, then the top and right faces receding */}
      <rect x="3" y="7" width="14" height="14" rx="1" />
      <path d="M3.4 7.3l3.6 -3.8a1 1 0 0 1 .7 -.3h12.3a1 1 0 0 1 1 1v12.3a1 1 0 0 1 -.3 .7l-3.8 3.6" />
      <path d="M17 7l4 -3.8" />
      {/* the hole, and its far end showing through it */}
      <circle cx="10" cy="14" r="4.2" />
      <path d="M8.2 10.2a4.2 4.2 0 0 0 5.6 5.6" />
    </svg>
  );
}

// ---------- body and senses: one figure / one face, with the part in question solid ----------

type Part = "head" | "arm" | "torso" | "leg";
const PARTS: Record<Part | "armL" | "legL", React.ReactNode> = {
  head: <circle cx="12" cy="4.2" r="3" />,
  torso: <rect x="8" y="8.4" width="8" height="8.4" rx="2" />,
  armL: <rect x="3.2" y="8.4" width="3.6" height="9.4" rx="1.8" />,
  arm: <rect x="17.2" y="8.4" width="3.6" height="9.4" rx="1.8" />,
  legL: <rect x="7.9" y="18" width="3.8" height="5.4" rx="1.6" />,
  leg: <rect x="12.3" y="18" width="3.8" height="5.4" rx="1.6" />,
};
// the whole figure outlined, with one part filled in
function Body({ highlight, size = "1em", ...props }: IconBaseProps & { highlight: Part }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" width={size} height={size} {...props}>
      {Object.entries(PARTS).map(([key, shape]) => (
        <g key={key} fill={key === highlight ? "currentColor" : "none"}>
          {shape}
        </g>
      ))}
    </svg>
  );
}
export const BodyHead = (props: IconBaseProps) => <Body highlight="head" {...props} />;
export const BodyArm = (props: IconBaseProps) => <Body highlight="arm" {...props} />;
export const BodyTorso = (props: IconBaseProps) => <Body highlight="torso" {...props} />;
export const BodyLeg = (props: IconBaseProps) => <Body highlight="leg" {...props} />;

type Sense = "ear" | "nose" | "eye" | "mouth";
const FEATURE: Record<Sense, React.ReactNode> = {
  ear: (
    <g fill="currentColor" stroke="none">
      <path d="M6 7.8a3.8 4.2 0 0 0 0 8.4z" />
      <path d="M18 7.8a3.8 4.2 0 0 1 0 8.4z" />
    </g>
  ),
  nose: <path d="M12 8.6l-2.4 6.2h4.8z" fill="currentColor" strokeWidth="1.4" />,
  eye: (
    <g fill="currentColor" stroke="none">
      <ellipse cx="9" cy="10.6" rx="1.6" ry="2" />
      <ellipse cx="15" cy="10.6" rx="1.6" ry="2" />
    </g>
  ),
  mouth: <path d="M8.2 15a4.6 3.6 0 0 0 7.6 0z" fill="currentColor" strokeWidth="1.6" />,
};
// the same face outline, with only one feature drawn
function Face({ sense, size = "1em", ...props }: IconBaseProps & { sense: Sense }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width={size} height={size} {...props}>
      <ellipse cx="12" cy="12" rx="6.6" ry="8.6" />
      {FEATURE[sense]}
    </svg>
  );
}
export const FaceEar = (props: IconBaseProps) => <Face sense="ear" {...props} />;
export const FaceNose = (props: IconBaseProps) => <Face sense="nose" {...props} />;
export const FaceEye = (props: IconBaseProps) => <Face sense="eye" {...props} />;
export const FaceMouth = (props: IconBaseProps) => <Face sense="mouth" {...props} />;

// ---------- materials, in phosphor's filled style (256 box, facets as gaps) ----------

// "stone": a faceted rock
export function Rock(props: IconBaseProps) {
  const mask = useId();
  return (
    <Shape {...props}>
      <mask id={mask}>
        <rect width="256" height="256" fill="white" />
        <path d="M104 72 L132 128 L96 196 M132 128 L196 140" stroke="black" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </mask>
      <path d="M92 52 L170 44 L226 112 L212 190 L120 214 L36 176 L32 104 Z" strokeLinejoin="round" mask={`url(#${mask})`} />
    </Shape>
  );
}

// "earth, ground": rolling hills, the front one set apart from the back one by a gap
export function RollingHills(props: IconBaseProps) {
  const mask = useId();
  const front = "M16 216 V166 C 40 120, 74 100, 104 100 C 146 100, 182 146, 206 216 Z";
  return (
    <Shape {...props}>
      <mask id={mask}>
        <rect width="256" height="256" fill="white" />
        <path d={front} fill="black" stroke="black" strokeWidth="28" strokeLinejoin="round" />
      </mask>
      <path
        d="M70 216 C 96 112, 140 64, 174 64 C 208 64, 232 104, 240 146 V216 Z"
        mask={`url(#${mask})`}
      />
      <path d={front} strokeLinejoin="round" />
    </Shape>
  );
}

// "fabric": a swatch of cloth, pinking-shear zigzag on two edges, with a seam
export function FabricSwatch(props: IconBaseProps) {
  const mask = useId();
  return (
    <Shape {...props}>
      <mask id={mask}>
        <rect width="256" height="256" fill="white" />
        <path d="M64 192 V64 H192" stroke="black" strokeWidth="12" strokeDasharray="18 14" strokeLinecap="round" fill="none" />
      </mask>
      <path
        d="M40 52 a12 12 0 0 1 12 -12 H216 l12 14 l-12 14 l12 14 l-12 14 l12 14 l-12 14 l12 14 l-12 14 l12 14 l-12 14 l12 14 l-12 14 l-14 12 l-14 -12 l-14 12 l-14 -12 l-14 12 l-14 -12 l-14 12 l-14 -12 l-14 12 l-14 -12 l-14 12 l-14 -12 H52 a12 12 0 0 1 -12 -12 Z"
        strokeLinejoin="round"
        mask={`url(#${mask})`}
      />
    </Shape>
  );
}

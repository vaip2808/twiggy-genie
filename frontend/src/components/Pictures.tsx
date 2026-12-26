// Small drawings. All are decoration: the words next to them say the same thing.
import type { ReactNode } from "react";

const PLATE = <ellipse cx="32" cy="50" rx="27" ry="6" fill="#dfbfb9" />;
const BOWL = <path d="M8 32h48c0 14-9 22-24 22S8 46 8 32z" fill="#c2410c" />;

const FOOD: Record<string, ReactNode> = {
  // A rolled dosa with chutney
  "South Indian": (
    <>
      {PLATE}
      <path d="M8 44 46 16c5-3 11 4 7 9L18 50c-7 3-14-1-10-6z" fill="#d98a3d" />
      <path d="m16 44 34-25M22 46l30-22" stroke="#b5662a" strokeWidth="2" fill="none" />
      <path d="M38 42h18c0 7-4 10-9 10s-9-3-9-10z" fill="#c2410c" />
      <ellipse cx="47" cy="42" rx="9" ry="3" fill="#fdf9f3" />
    </>
  ),
  // Curry in a kadai, with a naan
  "North Indian": (
    <>
      <path d="M34 30C36 14 48 8 56 12s4 16-4 24z" fill="#e9bf83" />
      <path d="M46 18l2 2m2 5 2 1m-9 0 2 2" stroke="#b5662a" strokeWidth="2.5" />
      {BOWL}
      <ellipse cx="32" cy="32" rx="24" ry="7" fill="#d9722e" />
      <path d="m20 30 6-2 3 4-6 2zm15 1 6-2 3 4-6 2z" fill="#fdf9f3" />
      <path d="M31 28c2-3 5-3 6-1-2 2-4 2-6 1z" fill="#296b3c" />
    </>
  ),
  // Noodles and chopsticks
  Chinese: (
    <>
      <path d="m36 30 16-24m-9 25L58 10" stroke="#5b403b" strokeWidth="2.5" />
      <path d="M12 32c0-14 40-14 40 0z" fill="#e8b04e" />
      <path
        d="M17 31c2-8 8-8 10 0m-2 0c2-9 9-9 11 0m-2 0c2-8 9-8 12 0"
        stroke="#b5762a"
        strokeWidth="2"
        fill="none"
      />
      {BOWL}
      <path d="M14 40h36" stroke="#e8b04e" strokeWidth="2.5" />
    </>
  ),
  // Vada pav
  "Street Food": (
    <>
      {PLATE}
      <path d="M12 30c0-22 40-22 40 0z" fill="#d98a3d" />
      <path d="M22 20l2 1m7-4h2m7 4 2-1" stroke="#fdf9f3" strokeWidth="2.5" />
      <path d="M10 31c4-3 7 3 11 0s7 3 11 0 7 3 11 0 7 3 11 0v5H10z" fill="#296b3c" />
      <rect x="13" y="33" width="38" height="8" rx="4" fill="#e8b04e" />
      <path d="M12 41h40c0 6-3 9-8 9H20c-5 0-8-3-8-9z" fill="#d98a3d" />
    </>
  ),
  // Salad
  Healthy: (
    <>
      <path d="M14 32C8 18 22 12 28 24c2-14 18-14 16 0 8-8 16 0 8 8z" fill="#4d9a5f" />
      <path d="M20 32c0-6-1-9-3-11m19 11c0-7 1-11 2-14" stroke="#296b3c" strokeWidth="2" />
      <circle cx="29" cy="28" r="5" fill="#c9402a" />
      <circle cx="46" cy="29" r="4" fill="#c9402a" />
      {BOWL}
    </>
  ),
  // Fish
  Seafood: (
    <>
      {PLATE}
      <path
        d="M6 34c10-18 32-18 42-3l11-9c-2 8-2 14 0 22l-11-8C38 50 16 50 6 34z"
        fill="#d9722e"
      />
      <path d="M20 24c4 6 4 14 0 20" stroke="#c2410c" strokeWidth="2" fill="none" />
      <path
        d="M29 28c2 4 2 8 0 12m8-11c2 3 2 7 0 10"
        stroke="#fdf9f3"
        strokeWidth="2"
        fill="none"
      />
      <circle cx="14" cy="32" r="2" fill="#1c1b18" />
    </>
  ),
  // A sealed handi
  Biryani: (
    <>
      <path d="M12 28h40c6 10 2 26-10 26H22C10 54 6 38 12 28z" fill="#b8652f" />
      <path d="M12 36h40" stroke="#e8b04e" strokeWidth="3" />
      <path d="M14 26c2-12 34-12 36 0z" fill="#fdf0d2" stroke="#dfbfb9" />
      <path d="m22 22 3-4m5 4 1-5m7 6 4-4" stroke="#d98a3d" strokeWidth="2.5" />
      <path d="M31 16c1-5 6-6 8-4-1 4-5 5-8 4z" fill="#296b3c" />
      <rect x="9" y="25" width="46" height="5" rx="2.5" fill="#c2410c" />
    </>
  ),
  // Gulab jamun
  Desserts: (
    <>
      <circle cx="22" cy="28" r="10" fill="#7b3416" />
      <circle cx="42" cy="28" r="10" fill="#7b3416" />
      <circle cx="32" cy="23" r="10" fill="#934420" />
      <path d="M27 18c2-2 4-3 6-2" stroke="#e9bf83" strokeWidth="2.5" fill="none" />
      <path d="M8 32h48c0 14-9 22-24 22S8 46 8 32z" fill="#e8b04e" />
      <path d="M14 38h36" stroke="#fdf9f3" strokeWidth="2.5" />
    </>
  ),
};

/** A drawing of the restaurant's kind of food, not of the dish itself. */
export function CuisinePicture({ cuisine }: { cuisine: string | undefined }) {
  const drawing = cuisine && Object.hasOwn(FOOD, cuisine) ? FOOD[cuisine] : null;
  if (!drawing) return null;
  return (
    <svg className="cuisine" viewBox="0 0 64 64" strokeLinecap="round" aria-hidden="true">
      {drawing}
    </svg>
  );
}

/** One for each stage of an order. */
const STAGE_DRAWINGS = {
  PLACED: (
    <>
      <path
        d="M12 3h24v30l-4-3-4 3-4-3-4 3-4-3-4 3z"
        fill="#fff"
        stroke="#c2410c"
        strokeWidth="3"
      />
      <path d="M18 11h12M18 18h12" stroke="#1c1b18" strokeWidth="3" />
    </>
  ),
  ACCEPTED: (
    <>
      <path d="M9 16h30v17H9z" fill="#fbe3b0" stroke="#1c1b18" strokeWidth="2.5" />
      <path d="M9 4h30l4 11H5z" fill="#c2410c" />
      <path d="M17 4l-2 11M31 4l2 11M24 4v11" stroke="#fdf9f3" strokeWidth="3" />
      <path d="M17 25l5 5 9-9" stroke="#296b3c" strokeWidth="4" fill="none" />
    </>
  ),
  PREPARING: (
    <>
      <path
        d="M17 2q-3 3 0 6M24 2q-3 3 0 6M31 2q-3 3 0 6"
        stroke="#7d736b"
        strokeWidth="2.5"
        fill="none"
      />
      <path d="M10 17h28v11q0 5-5 5H15q-5 0-5-5z" fill="#c2410c" />
      <path d="M4 20h6M38 20h6" stroke="#1c1b18" strokeWidth="4" />
      <path d="M8 14h32" stroke="#1c1b18" strokeWidth="4" />
    </>
  ),
  OUT_FOR_DELIVERY: (
    <>
      <rect x="2" y="5" width="15" height="13" rx="2" fill="#c2410c" />
      <path d="M2 10h15" stroke="#fdf9f3" strokeWidth="2" />
      <path d="M5 21h16l4 6h7l3-10-3-9h5" stroke="#296b3c" strokeWidth="4" fill="none" />
      <path d="M35 17l4 10" stroke="#296b3c" strokeWidth="4" />
      <g fill="#fff" stroke="#1c1b18" strokeWidth="3">
        <circle cx="11" cy="28" r="5" />
        <circle cx="39" cy="28" r="5" />
      </g>
    </>
  ),
  DELIVERED: (
    <>
      <path d="M10 16v17h28V16" fill="#fbe3b0" stroke="#1c1b18" strokeWidth="2.5" />
      <path d="M5 18L24 4l19 14" stroke="#c2410c" strokeWidth="5" fill="none" />
      <path d="M19 33V22h10v11z" fill="#296b3c" />
    </>
  ),
};
export type Stage = keyof typeof STAGE_DRAWINGS;

export function StagePicture({ stage }: { stage: Stage }) {
  return (
    <svg
      viewBox="0 0 48 36"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {STAGE_DRAWINGS[stage]}
    </svg>
  );
}

/** The tiffin's lid closes, then a tick appears. */
export function ClosingTiffin() {
  return (
    <svg className="closing" viewBox="0 0 120 130" strokeLinecap="round" aria-hidden="true">
      <rect x="22" y="88" width="76" height="28" rx="6" fill="#c2410c" />
      <rect x="22" y="58" width="76" height="28" rx="6" fill="#b8432e" />
      <path d="M28 66h64M28 96h64" stroke="#fff" strokeOpacity="0.3" strokeWidth="3" />
      <g className="closing-lid">
        <path d="M20 56c0-18 80-18 80 0z" fill="#c2410c" />
        <rect x="52" y="34" width="16" height="9" rx="4" fill="#5b403b" />
      </g>
      <g className="closing-tick">
        <circle cx="92" cy="104" r="20" fill="#296b3c" stroke="#fff" strokeWidth="4" />
        <path d="m83 104 7 7 12-13" stroke="#fff" strokeWidth="5" fill="none" />
      </g>
    </svg>
  );
}

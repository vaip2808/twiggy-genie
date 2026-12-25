import { wantsLessMotion } from "./motion";

const FLIGHT = 700; // milliseconds
const STEPS = 14;
const PLATE = 96; // pixels across, at most

/** The plate flies from its card into the tiffin, or into the cart bar on a phone. */
export function flyToTiffin(plate: HTMLImageElement, dishId: string): void {
  // Old browsers can't, and some people don't want to see things move.
  if (!plate.animate || wantsLessMotion()) return;

  const tier = document.querySelector<HTMLElement>(`[data-dish="${CSS.escape(dishId)}"]`);
  const onScreen = !!tier?.getClientRects().length; // phones hide the tiffin
  const target = onScreen ? tier : document.querySelector<HTMLElement>(".cart-toggle");
  if (!target) return;
  target.scrollIntoView({ block: "nearest" });

  const photo = plate.getBoundingClientRect();
  const size = Math.min(photo.width, photo.height, PLATE);
  const from = {
    left: photo.left + (photo.width - size) / 2,
    top: photo.top + (photo.height - size) / 2,
  };
  const to = target.getBoundingClientRect();
  const x = to.left + Math.min(to.width / 2, 120) - (from.left + size / 2);
  const y = to.top + to.height / 2 - (from.top + size / 2);
  // Of the arc. Lower near the top, so the plate stays on the screen.
  const height = Math.max(0, Math.min(140, from.top, to.top));

  const flying = plate.cloneNode() as HTMLImageElement;
  flying.className = "flying";
  flying.setAttribute("aria-hidden", "true");
  Object.assign(flying.style, {
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${size}px`,
    height: `${size}px`,
  });
  document.body.append(flying);

  const arc = Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS;
    const up = 4 * height * t * (1 - t);
    return {
      transform: `translate(${x * t}px, ${y * t - up}px) rotate(${t}turn) scale(${1 - 0.6 * t})`,
      opacity: t === 1 ? 0 : 1,
    };
  });
  const flight = flying.animate(arc, { duration: FLIGHT, easing: "ease-in-out" });
  const land = () => flying.remove();
  flight.onfinish = land;
  flight.oncancel = land;

  if (onScreen) {
    target.style.animationDelay = `${FLIGHT * 0.8}ms`; // it drops in as the plate arrives
  } else {
    const nudge = [{}, { transform: "translateY(3px)", background: "var(--amber-light)" }, {}];
    target.animate(nudge, { duration: 350, delay: FLIGHT * 0.9 });
  }
}

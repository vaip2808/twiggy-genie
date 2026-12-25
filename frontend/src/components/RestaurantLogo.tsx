import type { Restaurant } from "../types";
import { CuisinePicture } from "./Pictures";

/** With 13, no two restaurants in a city that sell the same kind of food look alike. */
const COLOURS = [
  "#fbe3b0",
  "#cfe8d3",
  "#f8cfc4",
  "#cfe3ee",
  "#f3d9ec",
  "#e3dcc3",
  "#ffd9a0",
  "#d6d6f0",
  "#b9e0da",
  "#f6b9a6",
  "#e4ecb4",
  "#d9c7b8",
  "#c4d4a8",
];

export const logoColour = (id: string) =>
  COLOURS[(Number.parseInt(id.replace(/\D/g, ""), 10) || 0) % COLOURS.length]!;

/** A badge with the kind of food the restaurant sells, whatever its name says. */
export function RestaurantLogo({ restaurant }: { restaurant: Restaurant }) {
  return (
    <span
      className="restaurant-logo"
      style={{ background: logoColour(restaurant.id) }}
      aria-hidden="true"
    >
      <CuisinePicture cuisine={restaurant.cuisine} />
    </span>
  );
}

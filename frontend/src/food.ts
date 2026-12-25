import biryani from "./assets/food/biryani.webp";
import chinese from "./assets/food/chinese.webp";
import desserts from "./assets/food/desserts.webp";
import healthy from "./assets/food/healthy.webp";
import northIndian from "./assets/food/north-indian.webp";
import seafood from "./assets/food/seafood.webp";
import southIndian from "./assets/food/south-indian.webp";
import streetFood from "./assets/food/street-food.webp";
import type { RestaurantHit } from "./types";

/** A photo of each kind of food, and how to ask Genie for it. */
export const FOOD = new Map([
  ["South Indian", { photo: southIndian, request: "Show me South Indian places" }],
  ["North Indian", { photo: northIndian, request: "Show me North Indian places" }],
  ["Biryani", { photo: biryani, request: "Show me biryani places" }],
  ["Chinese", { photo: chinese, request: "Show me Chinese places" }],
  ["Street Food", { photo: streetFood, request: "Show me street food places" }],
  ["Healthy", { photo: healthy, request: "Show me places for healthy food" }],
  ["Seafood", { photo: seafood, request: "Show me seafood places" }],
  ["Desserts", { photo: desserts, request: "Show me dessert places" }],
]);

export interface Craving {
  cuisine: string;
  photo: string;
  request: string;
  /** The cheapest dish, in rupees. */
  from: number;
}

/** The kinds of food these restaurants offer, in the order of FOOD. */
export function cravings(restaurants: RestaurantHit[]): Craving[] {
  return [...FOOD].flatMap(([cuisine, food]) => {
    const prices = restaurants.filter((r) => r.cuisine === cuisine).map((r) => r.lowest_price);
    return prices.length ? [{ cuisine, ...food, from: Math.min(...prices) }] : [];
  });
}

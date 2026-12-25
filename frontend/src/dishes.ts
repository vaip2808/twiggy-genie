import { FOOD } from "./food";
import type { DishHit, RestaurantHit } from "./types";

const FILES = import.meta.glob<string>("./assets/dishes/*.webp", {
  eager: true,
  import: "default",
});

/** The photo for a kind of dish: "Masala Dosa (Large)" and "Masala Dosa" share one. */
export function dishPhoto(name: string): string | undefined {
  const kind = name.split(" (")[0]!.toLowerCase().replaceAll(" ", "-");
  return FILES[`./assets/dishes/${kind}.webp`];
}

export interface Featured {
  restaurant: RestaurantHit;
  /** The featured dish comes first. */
  dishes: DishHit[];
  photo: string | undefined;
}

/** Features a dish of each restaurant, so that the large photos differ if they can. */
export function featured(restaurants: RestaurantHit[]): Featured[] {
  const used = new Set<string | undefined>();
  return restaurants.map((restaurant) => {
    const { top_dishes, cuisine } = restaurant;
    const first = top_dishes.find((dish) => !used.has(dishPhoto(dish.name))) ?? top_dishes[0];
    const photo = (first && dishPhoto(first.name)) ?? FOOD.get(cuisine)?.photo;
    used.add(photo);
    const dishes = first ? [first, ...top_dishes.filter((dish) => dish !== first)] : [];
    return { restaurant, dishes, photo };
  });
}

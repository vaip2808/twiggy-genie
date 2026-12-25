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

/** The photo in an empty cart: vegetarian, so that it suits everyone. */
export const EMPTY_CART_PHOTO = dishPhoto("Veg Dum Biryani");

export interface Featured<R extends RestaurantHit> {
  restaurant: R;
  /** The featured dish comes first. */
  dishes: DishHit[];
  photo: string | undefined;
}

/** Features a dish of each restaurant, so that the large photos differ if they can. */
export function featured<R extends RestaurantHit>(restaurants: R[]): Featured<R>[] {
  const used = new Map<string | undefined, number>();
  const uses = (dish: DishHit) => used.get(dishPhoto(dish.name)) ?? 0;
  return restaurants.map((restaurant) => {
    const { top_dishes, cuisine } = restaurant;
    const first = top_dishes.reduce<DishHit | undefined>(
      (best, dish) => (best && uses(best) <= uses(dish) ? best : dish),
      undefined,
    );
    const photo = (first && dishPhoto(first.name)) ?? FOOD.get(cuisine)?.photo;
    used.set(photo, (used.get(photo) ?? 0) + 1);
    const dishes = first ? [first, ...top_dishes.filter((dish) => dish !== first)] : [];
    return { restaurant, dishes, photo };
  });
}

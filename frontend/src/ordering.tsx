import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { Stepper } from "./components/Stepper";
import { flyToTiffin } from "./flight";
import type { useSession } from "./session";
import { ALLERGENS, type Cart, type Diet, DIETS, type Restaurant } from "./types";

export type Actions = ReturnType<typeof useSession>["actions"];

interface Options {
  restaurant: Restaurant;
  cart: Cart | null;
  disabled: boolean;
  actions: Actions;
}

type DishName = { id: string; name: string };

/** Adding dishes of one restaurant. The server checks every dish again. */
export function useOrdering({ restaurant, cart, disabled, actions }: Options) {
  const [adding, setAdding] = useState(false);
  const [switchFor, setSwitchFor] = useState<DishName | null>(null);
  const other = cart?.restaurant && cart.restaurant.id !== restaurant.id && cart.restaurant;
  const locked = disabled || adding;

  const photos = useRef(new Map<string, HTMLImageElement | null>());
  const added = useRef<string | null>(null); // takes off once the server has accepted it
  useLayoutEffect(() => {
    const dishId = added.current;
    if (!dishId || !cart?.items.some((item) => item.dish_id === dishId)) return;
    added.current = null;
    const plate = photos.current.get(dishId);
    if (plate) flyToTiffin(plate, dishId);
  }, [cart]);

  function add(dishId: string, work: (dishId: string) => Promise<void>) {
    added.current = dishId;
    void change(() => work(dishId));
  }

  async function change(work: () => Promise<void>) {
    setAdding(true);
    await work();
    setAdding(false);
    setSwitchFor(null);
  }

  return {
    /** The photo that flies to the tiffin when one of these dishes is added. */
    photoOf:
      (...dishIds: string[]) =>
      (image: HTMLImageElement | null) => {
        for (const id of dishIds) photos.current.set(id, image);
      },

    /** An Add button, or the quantity once the dish is in the cart. */
    button(dish: DishName): ReactNode {
      const inCart = cart?.items.find((item) => item.dish_id === dish.id);
      if (inCart)
        return (
          <Stepper
            name={dish.name}
            quantity={inCart.quantity}
            disabled={locked}
            onQuantity={(quantity) =>
              void change(() => actions.setQuantity(dish.id, quantity))
            }
          />
        );
      return (
        <button
          className="add"
          disabled={locked}
          aria-label={`Add ${dish.name} from ${restaurant.name}`}
          onClick={() => (other ? setSwitchFor(dish) : add(dish.id, actions.add))}
        >
          Add
        </button>
      );
    },

    /** Only one restaurant fits in a cart, so ask before replacing it. */
    question: switchFor && other && (
      <div
        className="place-switch"
        role="alert"
        ref={(element) => element?.scrollIntoView?.({ block: "nearest" })}
      >
        <p>
          Your cart has dishes from {other.name}. Replace them with {switchFor.name}?
        </p>
        <button
          className="add"
          disabled={locked}
          onClick={() => add(switchFor.id, actions.replaceCart)}
        >
          Replace
        </button>
        <button className="button-link" disabled={adding} onClick={() => setSwitchFor(null)}>
          Keep my cart
        </button>
      </div>
    ),
  };
}

const allergenName = (a: string) =>
  (ALLERGENS[a as keyof typeof ALLERGENS] ?? a).toLowerCase();

export const contains = (allergens: string[]) =>
  `Contains ${allergens.map(allergenName).join(", ")}`;

/** Why the server blocks a dish: ["diet:veg", "allergen:soy"] in words. */
export function whyBlocked(reasons: string[]): string {
  const of = (kind: string) =>
    reasons.filter((r) => r.startsWith(`${kind}:`)).map((r) => r.slice(kind.length + 1));
  const diets = of("diet").map((d) => `Doesn’t fit a ${dietName(d)} diet`);
  const allergens = of("allergen");
  return [...diets, ...(allergens.length ? [contains(allergens)] : [])].join(". ");
}

const dietName = (diet: string) =>
  diet === "jain" ? "Jain" : (DIETS[diet as Diet] ?? diet).toLowerCase();

/** "Masala Dosa (Large)" and "Masala Dosa" are the same kind of dish. */
export function byKind<D extends { name: string }>(dishes: D[]): [string, D[]][] {
  const kinds = new Map<string, D[]>();
  for (const dish of dishes) {
    const kind = dish.name.split(" (")[0]!;
    kinds.set(kind, [...(kinds.get(kind) ?? []), dish]);
  }
  return [...kinds];
}

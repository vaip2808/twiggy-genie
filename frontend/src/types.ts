// The parts of the API's answers that the app uses. See backend/app/schemas.py.

export const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
export const ALLERGENS = {
  dairy: "Dairy",
  egg: "Egg",
  gluten: "Gluten",
  peanut: "Peanut",
  shellfish: "Shellfish",
  soy: "Soy",
  tree_nut: "Tree nuts",
};
export const DIETS = {
  veg: "Veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-veg",
};
export type Diet = keyof typeof DIETS;

export interface Preferences {
  address: string | null;
  city: string;
  diet: Diet;
  allergens: string[];
  budget: number | null;
}

export interface Profile extends Preferences {
  email: string | null;
  name: string | null;
}

export interface Restaurant {
  id: string;
  name: string;
  cuisine?: string;
}

/** An open restaurant with food that is safe for the user. */
export interface RestaurantHit extends Restaurant {
  cuisine: string;
  rating: number;
  /** Of the fastest dish. */
  eta_minutes: number;
  lowest_price: number;
  top_dishes: DishHit[];
}

/** A restaurant in the list to browse, open or closed. */
export interface Place extends RestaurantHit {
  city: string;
  open_hours: string;
  is_open_now: boolean;
  /** How many of its dishes fit the user. */
  matching_dishes: number;
}

export interface MenuDish extends DishHit {
  veg_type: "veg" | "egg" | "nonveg";
  spice_level: number;
  allowed: boolean;
  /** Like "diet:veg" or "allergen:soy". */
  blocked_reasons: string[];
}

export interface DishHit {
  id: string;
  name: string;
  price: number;
  eta_minutes: number;
  allergens: string[];
}

export interface LineItem {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  line_total: number;
}

export interface Cart {
  restaurant: Restaurant | null;
  items: (LineItem & { blocked_reasons: string[] })[];
  total: number;
  eta_minutes: number | null;
}

export interface Preview {
  confirmation_id: string;
  expires_at: string;
  restaurant: Restaurant;
  items: LineItem[];
  total: number;
  address: string;
  eta_minutes: number;
  over_budget: boolean;
  needs_second_confirmation: boolean;
  warnings: string[];
}

export type OrderStatus =
  "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";

export interface Order {
  id: string;
  status: OrderStatus;
  restaurant_id: string;
  restaurant_name: string;
  cuisine: string;
  items: LineItem[];
  total: number;
  address: string;
  placed_at: string;
  /** Null once cancelled. */
  estimated_delivery_at: string | null;
  can_cancel: boolean;
  events: { status: OrderStatus; at: string }[];
}

export interface Usual {
  restaurant: Restaurant | null;
  items: LineItem[];
  total: number;
  can_order_now: boolean;
}

export interface ChatHistory {
  messages: {
    role: "user" | "genie";
    text: string;
    tools: string[];
    restaurants?: RestaurantHit[];
  }[];
  preview: Preview | null;
  answering: boolean;
  asked_again: boolean;
}

/** What POST /api/chat streams. */
export type ChatEvent =
  | { type: "text"; data: { text: string } }
  | { type: "tool_start"; data: { step: number; tool: string } }
  | { type: "tool_end"; data: { step: number; tool: string; ok: boolean; summary: string } }
  | { type: "restaurants"; data: { restaurants: RestaurantHit[] } }
  | { type: "cart"; data: Cart }
  | { type: "preview"; data: Preview }
  | { type: "confirm_again"; data: { confirmation_id: string } }
  | { type: "order"; data: Order }
  | { type: "done"; data: { seconds: number; tool_calls: number } }
  | { type: "error"; data: { code: string; message: string } };

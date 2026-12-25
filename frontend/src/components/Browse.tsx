import { useEffect, useRef, useState } from "react";

import { type Api, ApiError } from "../api";
import { dishPhoto, type Featured, featured } from "../dishes";
import { FOOD } from "../food";
import type { Actions } from "../ordering";
import type { Cart, Place } from "../types";
import { Icon } from "./Icon";
import { Menu } from "./Menu";
import { RestaurantLogo } from "./RestaurantLogo";

/** All vegetarian, so that nobody is greeted by food they don't eat. */
const BANNERS = [
  { cuisine: "South Indian", title: "Crisp dosas and soft idlis", dish: "Masala Dosa" },
  { cuisine: "North Indian", title: "Slow-cooked dals and curries", dish: "Dal Makhani" },
  { cuisine: "Street Food", title: "Pani puri and pav bhaji", dish: "Pav Bhaji" },
  { cuisine: "Biryani", title: "Biryani from the handi", dish: "Paneer Biryani" },
  { cuisine: "Healthy", title: "Light bowls and salads", dish: "Quinoa Salad" },
  { cuisine: "Chinese", title: "Noodles and Manchurian", dish: "Veg Manchurian" },
];

const TYPING = 300; // milliseconds without a key press before searching

interface Props {
  api: Api;
  cart: Cart | null;
  disabled: boolean;
  actions: Actions;
}

/** Every restaurant in the user's city with food that fits them. */
export function Browse({ api, ...ordering }: Props) {
  const [text, setText] = useState("");
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [open, setOpen] = useState<Place | null>(null);
  const { places, all, city, error, retry } = usePlaces(api, text);

  // Leaving a menu goes back to the same place in the list.
  const list = useRef<HTMLDivElement>(null);
  const scrolled = useRef(0);
  useEffect(() => {
    if (list.current) list.current.scrollTop = open ? 0 : scrolled.current;
  }, [open]);

  const cuisines = [...FOOD.keys()].filter((c) => all?.some((p) => p.cuisine === c));
  const banners = BANNERS.filter((b) => cuisines.includes(b.cuisine)).slice(0, 2);
  const shown = places?.filter((p) => !cuisine || p.cuisine === cuisine);

  return (
    <main
      className="browse"
      ref={list}
      aria-label={open ? open.name : "Restaurants"}
      tabIndex={-1}
    >
      {open ? (
        <Menu
          key={open.id}
          api={api}
          restaurant={open}
          onBack={() => setOpen(null)}
          {...ordering}
        />
      ) : (
        <>
          <div className="browse-top">
            <label className="browse-search">
              <Icon name="search" />
              <span className="visually-hidden">Search dishes or restaurants</span>
              <input
                type="search"
                maxLength={100}
                placeholder={`Search dishes or restaurants${city ? ` in ${city}` : ""}`}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            {!text.trim() && banners.length > 0 && (
              <ul className="banners">
                {banners.map((banner) => (
                  <li key={banner.cuisine}>
                    <button onClick={() => setCuisine(banner.cuisine)}>
                      <img src={dishPhoto(banner.dish)} width={480} height={480} alt="" />
                      <span>{banner.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {cuisines.length > 0 && (
              <div className="kinds" role="group" aria-label="Kind of food">
                {[null, ...cuisines].map((kind) => (
                  <button
                    key={kind ?? "All"}
                    aria-pressed={cuisine === kind}
                    onClick={() => setCuisine(kind)}
                  >
                    {kind ?? "All"}
                  </button>
                ))}
              </div>
            )}
          </div>
          {error && (
            <div className="notice" role="alert">
              <p>{error}</p>
              <button className="button-link" onClick={retry}>
                Try again
              </button>
            </div>
          )}
          {!shown && !error && <p className="thinking">Finding restaurants</p>}
          {shown && (
            <p className="visually-hidden" role="status">
              {shown.length} {shown.length === 1 ? "restaurant" : "restaurants"}
            </p>
          )}
          {shown?.length === 0 && (
            <div className="browse-empty">
              <h2>Nothing matches</h2>
              <p>Dishes that don’t fit your diet or allergies are left out.</p>
              <button
                className="button-link"
                onClick={() => {
                  setText("");
                  setCuisine(null);
                }}
              >
                Show all restaurants
              </button>
            </div>
          )}
          {shown && shown.length > 0 && (
            <ul className="browse-list">
              {featured(shown).map((place) => (
                <PlaceCard
                  key={place.restaurant.id}
                  place={place}
                  onOpen={() => {
                    scrolled.current = list.current?.scrollTop ?? 0;
                    setOpen(place.restaurant);
                  }}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}

function PlaceCard({ place, onOpen }: { place: Featured<Place>; onOpen: () => void }) {
  const { restaurant, photo } = place;
  const count = restaurant.matching_dishes;
  return (
    <li className={restaurant.is_open_now ? undefined : "closed"}>
      <button onClick={onOpen}>
        <span className="browse-photo">
          <img src={photo} width={480} height={480} loading="lazy" alt="" />
          <span className="browse-time">
            {restaurant.is_open_now ? (
              <>
                <Icon name="clock" size={18} /> {restaurant.eta_minutes} min
              </>
            ) : (
              "Closed now"
            )}
          </span>
        </span>
        <RestaurantLogo restaurant={restaurant} />
        <strong>{restaurant.name}</strong>
        <span className="rating">
          <Icon name="star" size={16} /> {restaurant.rating.toFixed(1)}
          <span className="visually-hidden"> out of 5</span>
        </span>
        <small>
          {restaurant.cuisine} · {count} {count === 1 ? "dish" : "dishes"} for you
        </small>
      </button>
    </li>
  );
}

/** Searches while the user types. `all` is the list without a search. */
function usePlaces(api: Api, text: string) {
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [all, setAll] = useState<Place[] | null>(null);
  const [city, setCity] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const wanted = text.trim();

  useEffect(() => {
    let current = true; // false once a newer search has started
    const search = async () => {
      try {
        const found = await api.browse(wanted);
        if (!current) return;
        setPlaces(found);
        if (!wanted) setAll(found);
        if (found[0]) setCity(found[0].city);
        setError("");
      } catch (problem) {
        if (!(problem instanceof ApiError)) throw problem;
        if (current) setError(problem.message);
      }
    };
    const timer = setTimeout(search, wanted ? TYPING : 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [api, wanted, attempt]);

  return { places, all, city, error, retry: () => setAttempt((n) => n + 1) };
}

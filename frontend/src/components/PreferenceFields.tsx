import { dishPhoto } from "../dishes";
import { ALLERGENS, CITIES, DIETS, type Diet, type Preferences } from "../types";

export const NO_PREFERENCES = {
  address: null,
  city: "",
  diet: "" as Diet, // chosen by the user: guessing a diet would be unsafe
  allergens: [],
  budget: null,
} satisfies Preferences;

interface Props {
  value: Preferences;
  onChange: (value: Preferences) => void;
}

interface NameProps {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}

export function NameField({ value, onChange, required }: NameProps) {
  return (
    <label className="field">
      {required ? "Your name" : "Your name (optional)"}
      <input
        required={required}
        pattern=".*\S.*"
        title="Not only spaces"
        maxLength={60}
        autoComplete="name"
        placeholder="Ananya Rao"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Every photo is of food that people on that diet can eat. */
const DIET_CARDS: Record<Diet, { photo?: string; about: string }> = {
  veg: { photo: dishPhoto("Veg Thali"), about: "No egg, meat or fish" },
  jain: { photo: dishPhoto("Lemon Rice"), about: "Only Jain-friendly dishes" },
  eggetarian: { photo: dishPhoto("Egg Biryani"), about: "Veg, plus egg" },
  nonveg: { photo: dishPhoto("Butter Chicken"), about: "Everything" },
};

export function DietField({ value, onChange }: Props) {
  return (
    <fieldset>
      <legend className="visually-hidden">What do you eat?</legend>
      <div className="diet-cards">
        {(Object.keys(DIETS) as Diet[]).map((diet) => (
          <label key={diet} className="diet-card">
            <input
              type="radio"
              name="diet"
              required
              aria-label={DIETS[diet]}
              aria-describedby={`about-${diet}`}
              checked={value.diet === diet}
              onChange={() => onChange({ ...value, diet })}
            />
            <img src={DIET_CARDS[diet].photo} width={480} height={480} alt="" />
            <span className={`food-mark food-mark-${diet}`} aria-hidden="true" />
            <strong>{DIETS[diet]}</strong>
            <small id={`about-${diet}`}>{DIET_CARDS[diet].about}</small>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function AllergyFields({ value, onChange }: Props) {
  const toggle = (allergen: string) =>
    onChange({
      ...value,
      allergens: value.allergens.includes(allergen)
        ? value.allergens.filter((a) => a !== allergen)
        : [...value.allergens, allergen],
    });

  return (
    <fieldset>
      <legend>Any allergies?</legend>
      <div className="choices">
        {Object.entries(ALLERGENS).map(([allergen, label]) => (
          <label key={allergen} className="choice">
            <input
              type="checkbox"
              checked={value.allergens.includes(allergen)}
              onChange={() => toggle(allergen)}
            />
            {label}
          </label>
        ))}
      </div>
      <p className="hint">Dishes that contain these can't be added to your cart.</p>
    </fieldset>
  );
}

export function DeliveryFields({ value, onChange }: Props) {
  const set = (changes: Partial<Preferences>) => onChange({ ...value, ...changes });
  return (
    <>
      <label className="field">
        City
        <select required value={value.city} onChange={(e) => set({ city: e.target.value })}>
          <option value="" disabled>
            Choose a city
          </option>
          {CITIES.map((city) => (
            <option key={city}>{city}</option>
          ))}
        </select>
      </label>
      <label className="field">
        Delivery address
        <textarea
          required
          rows={2}
          maxLength={500}
          autoComplete="street-address"
          value={value.address ?? ""}
          onChange={(e) => set({ address: e.target.value || null })}
        />
      </label>
    </>
  );
}

export function BudgetField({ value, onChange }: Props) {
  return (
    <label className="field">
      Budget for one order in ₹ (optional)
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={1000000}
        step={1}
        aria-describedby="budget-hint"
        value={value.budget ?? ""}
        onChange={(e) =>
          onChange({ ...value, budget: e.target.value ? Number(e.target.value) : null })
        }
      />
      <span className="hint" id="budget-hint">
        You’re warned before an order costs more.
      </span>
    </label>
  );
}

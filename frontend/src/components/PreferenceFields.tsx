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

/** Everything on one page, for the profile. Signing up asks it in steps. */
export function PreferenceFields(props: Props) {
  return (
    <>
      <DietField {...props} />
      <AllergyFields {...props} />
      <DeliveryFields {...props} />
    </>
  );
}

interface DietProps extends Props {
  /** Shows each diet as a card with a photo. */
  cards?: Record<Diet, { photo?: string; about: string }>;
}

export function DietField({ value, onChange, cards }: DietProps) {
  return (
    <fieldset>
      <legend className={cards && "visually-hidden"}>What do you eat?</legend>
      <div className={cards ? "diet-cards" : "choices"}>
        {Object.entries(DIETS).map(([diet, label]) => (
          <label key={diet} className={cards ? "diet-card" : "choice"}>
            <input
              type="radio"
              name="diet"
              required
              aria-label={label}
              aria-describedby={cards && `about-${diet}`}
              checked={value.diet === diet}
              onChange={() => onChange({ ...value, diet: diet as Diet })}
            />
            {cards && (
              <img src={cards[diet as Diet].photo} width={480} height={480} alt="" />
            )}
            <span className={`food-mark food-mark-${diet}`} aria-hidden="true" />
            {cards ? <strong>{label}</strong> : label}
            {cards && <small id={`about-${diet}`}>{cards[diet as Diet].about}</small>}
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
      <div className="field-row">
        <label className="field">
          City
          <select
            required
            value={value.city}
            onChange={(e) => set({ city: e.target.value })}
          >
            <option value="" disabled>
              Choose a city
            </option>
            {CITIES.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Budget in ₹ (optional)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={1000000}
            step={1}
            value={value.budget ?? ""}
            onChange={(e) =>
              set({ budget: e.target.value ? Number(e.target.value) : null })
            }
          />
        </label>
      </div>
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

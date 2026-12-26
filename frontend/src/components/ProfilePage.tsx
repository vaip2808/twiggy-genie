import { type FormEvent, type RefObject, useEffect, useState } from "react";

import { type Api, ApiError } from "../api";
import type { Actions } from "../ordering";
import type { Cart, Order, Profile } from "../types";
import { Icon } from "./Icon";
import { PastOrders } from "./PastOrders";
import {
  AllergyFields,
  BudgetField,
  DeliveryFields,
  DietField,
  NameField,
} from "./PreferenceFields";

interface Props {
  api: Api;
  cart: Cart | null;
  /** The order being followed, which can be newer than the list. */
  order: Order | null;
  disabled: boolean;
  actions: Actions;
  /** Tells the rest of the page to ask before leaving. */
  unsaved: RefObject<boolean>;
  onSaved: () => void;
  onViewCart: () => void;
  onBrowse: () => void;
  onLeave: (go: () => void) => void;
  onSignedOut: (message?: string) => void;
}

/** What is sent, so that " Asha" and "Asha", or another order of allergies, are equal. */
const changesOf = ({ name, address, city, diet, allergens, budget }: Profile) => ({
  name: name?.trim() || null,
  address: address?.trim() || null,
  ...{ city, diet, budget, allergens: [...allergens].sort() },
});
const same = (a: Profile, b: Profile) =>
  JSON.stringify(changesOf(a)) === JSON.stringify(changesOf(b));

export function ProfilePage(props: Props) {
  const { api, unsaved, onSaved, onLeave, onSignedOut } = props;
  const [tab, setTab] = useState<"details" | "orders">("details");
  const [saved, setSaved] = useState<Profile | null>(null);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const changed = !!saved && !!draft && !same(saved, draft);

  useEffect(() => {
    unsaved.current = changed;
    if (!changed) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [changed, unsaved]);

  function show(profile: Profile) {
    setSaved(profile);
    setDraft(profile);
  }
  function explain(problem: unknown) {
    if (!(problem instanceof ApiError)) throw problem;
    if (problem.status === 401) onSignedOut("Your session has ended. Log in again.");
    else setError(problem.message);
  }
  useEffect(() => {
    api.profile().then(show, explain);
  }, [api]);

  function change(changes: Partial<Profile>) {
    setJustSaved(false);
    setDraft({ ...draft!, ...changes });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      show(await api.saveProfile(changesOf(draft!)));
      setJustSaved(true);
      onSaved();
    } catch (problem) {
      explain(problem);
    } finally {
      setBusy(false);
    }
  }

  const logOut = () =>
    onLeave(() => {
      api.logout().catch(() => {}); // sign out here even if the server is away
      onSignedOut();
    });

  const open = (next: typeof tab) => {
    if (next === tab) return;
    onLeave(() => {
      setDraft(saved);
      setJustSaved(false);
      setTab(next);
    });
  };

  return (
    <div className="profile">
      <header className="profile-top">
        <span className="avatar" aria-hidden="true">
          {initials(saved?.name) || <Icon name="person" size={30} />}
        </span>
        <div>
          <h2>{saved?.name || "Your profile"}</h2>
          {saved?.email && <p>{saved.email}</p>}
        </div>
        <button className="button-link" onClick={logOut}>
          Log out
        </button>
      </header>
      <nav className="profile-tabs" aria-label="Profile">
        <button
          aria-current={tab === "details" ? "page" : undefined}
          onClick={() => open("details")}
        >
          Your details
        </button>
        <button
          aria-current={tab === "orders" ? "page" : undefined}
          onClick={() => open("orders")}
        >
          Your orders
        </button>
      </nav>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {tab === "orders" && <PastOrders {...props} onProblem={explain} />}
      {tab === "details" && !draft && !error && (
        <p className="thinking">Opening your profile</p>
      )}
      {tab === "details" && draft && (
        <form onSubmit={save}>
          <section className="profile-box" aria-labelledby="about-you">
            <h3 id="about-you">About you</h3>
            <NameField value={draft.name ?? ""} onChange={(name) => change({ name })} />
          </section>
          <section className="profile-box" aria-labelledby="your-food">
            <h3 id="your-food">Your food</h3>
            <DietField value={draft} onChange={change} />
            <AllergyFields value={draft} onChange={change} />
            <BudgetField value={draft} onChange={change} />
          </section>
          <section className="profile-box" aria-labelledby="delivery">
            <h3 id="delivery">Delivery</h3>
            <DeliveryFields value={draft} onChange={change} />
          </section>
          <footer>
            <button className="button-primary" disabled={busy || !changed}>
              Save changes
            </button>
            <p role="status">{changed ? "Not saved yet" : justSaved && "Saved"}</p>
          </footer>
        </form>
      )}
    </div>
  );
}

/** "Asha Rao" is AR. */
function initials(name?: string | null): string {
  const words = name?.trim().split(/\s+/) ?? [];
  const letters = [words[0], words.length > 1 ? words.at(-1) : ""];
  return letters
    .map((word) => [...(word ?? "")][0] ?? "")
    .join("")
    .toUpperCase();
}

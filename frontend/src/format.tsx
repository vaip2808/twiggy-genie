import type { ReactNode } from "react";

import type { LineItem } from "./types";

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

/** Like "2 × Masala Dosa, 1 × Lassi". */
export const listed = (items: LineItem[]) =>
  items.map((i) => `${i.quantity} × ${i.name}`).join(", ");

/** Genie's reply. Only **bold** and "- " lists are formatted; the rest stays text, so
 *  nothing in a reply can become HTML or a link. */
export function formatReply(text: string): ReactNode {
  return text
    .trim()
    .split("\n")
    .map((line, i) => {
      const item = /^\s*[-*•] +(.*)/.exec(line);
      const parts = (item?.[1] ?? line)
        .split(/\*\*(.+?)\*\*/)
        .map((part, j) => (j % 2 ? <strong key={j}>{part}</strong> : part));
      return (
        <span key={i} className={item ? "line line-item" : "line"}>
          {parts}
        </span>
      );
    });
}

/** What people in India are likely to eat at this time. */
export function meal(now: Date): string {
  const hour = Number(
    now.toLocaleString("en-GB", { hour: "2-digit", timeZone: "Asia/Kolkata" }),
  );
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "snacks";
  return "dinner";
}

const INDIA = { timeZone: "Asia/Kolkata" } as const;

/** Like "8:05 pm", always in India. */
export const timeOf = (moment: string) =>
  new Date(moment)
    .toLocaleTimeString("en-IN", { ...INDIA, hour: "numeric", minute: "2-digit" })
    .toLowerCase();

/** Like "Today" or "Thu, 15 Jan", with the year when it isn't this one. */
export function dayOf(moment: string, now = new Date()): string {
  const day = (date: Date) => date.toLocaleDateString("en-CA", INDIA);
  const date = new Date(moment);
  if (day(date) === day(now)) return "Today";
  if (day(date) === day(new Date(now.getTime() - 24 * 3600 * 1000))) return "Yesterday";
  const sameYear = day(date).slice(0, 4) === day(now).slice(0, 4);
  return date.toLocaleDateString("en-IN", {
    ...INDIA,
    ...{ weekday: "short", day: "numeric", month: "short" },
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

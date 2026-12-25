import type { ReactNode } from "react";

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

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

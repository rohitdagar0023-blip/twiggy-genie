import { trackEventRequest } from "./api.ts";

export type ClientEventName =
  | "home_rail_viewed"
  | "recommendation_clicked"
  | "hero_search_submitted"
  | "combo_clicked"
  | "addon_suggested"
  | "addon_accepted"
  | "quick_bite_clicked"
  | "budget_meal_clicked";

/**
 * Best-effort, privacy-safe client event tracker. Never throws and never blocks UI.
 */
export function trackProductEvent(
  token: string | null | undefined,
  eventName: ClientEventName,
  properties: Record<string, string | number | boolean | null | undefined> = {},
  source: "web" | "chat" = "web",
): void {
  if (!token) return;
  const cleanProps: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(properties)) {
    if (v !== undefined) cleanProps[k] = v;
  }
  void trackEventRequest(token, {
    event_name: eventName,
    source,
    properties: cleanProps,
  }).catch(() => {
    // Non-blocking: analytics failure must never interrupt ordering UX.
  });
}

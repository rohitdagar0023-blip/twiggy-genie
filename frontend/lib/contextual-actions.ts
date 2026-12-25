import type { ChatMessageItem, GenieConversationState } from "./types.ts";

export interface ContextualActionChip {
  label: string;
  prompt: string;
}

/**
 * Generates contextual follow-up chips strictly driven by the actual latest
 * Genie response and backend conversation state (never static after every message).
 */
export function getContextualQuickActions(opts: {
  lastAssistantMessage?: ChatMessageItem;
  conversationState?: GenieConversationState | null;
  cartItemCount: number;
}): ContextualActionChip[] {
  const msg = opts.lastAssistantMessage;
  if (!msg) return [];

  if (msg.error) {
    return [
      { label: "Try again", prompt: "Please try that search again using open restaurants." },
      { label: "Show popular picks", prompt: "Show me the highest-rated open dishes near me." },
    ];
  }

  // Order preview active — guide clear, safe confirmation without auto-approving.
  if (msg.preview || opts.conversationState?.awaitingConfirmation) {
    return [
      { label: "Explain all charges", prompt: "Break down the subtotal, fees, taxes, and ETA for my preview." },
      { label: "Make cart cheaper", prompt: "Find a cheaper open alternative to lower my total." },
      { label: "Show another restaurant", prompt: "Show me another open restaurant option." },
    ];
  }

  // Recent tool call added to or inspected the cart.
  const touchedCart = msg.toolTraces?.some(
    (t) => (t.name === "add_to_cart" || t.name === "view_cart") && t.status === "done",
  );
  if (touchedCart && opts.cartItemCount > 0) {
    return [
      { label: "Add another dish", prompt: "Suggest a side or drink from the same restaurant that fits my budget." },
      { label: "Make it two", prompt: "Make it two." },
      { label: "Review my cart", prompt: "Preview my current cart and total with all charges." },
    ];
  }

  // Restaurants returned from search_restaurants (comparison context).
  if (msg.restaurants && msg.restaurants.length >= 2) {
    return [
      { label: `Menu for ${msg.restaurants[0].name}`, prompt: `Show me the safe menu for ${msg.restaurants[0].name} (${msg.restaurants[0].id}).` },
      { label: "Compare prices", prompt: "Compare the price bands, ratings, and ETAs of these restaurants." },
      { label: "Show more options", prompt: "Show me another restaurant option near me." },
    ];
  }

  // Dish recommendations returned from get_menu.
  if ((msg.recommendations && msg.recommendations.length > 0) || (msg.dishes && msg.dishes.length > 0)) {
    return [
      { label: "Find something cheaper", prompt: "Find a cheaper open option matching my profile." },
      { label: "Less spicy", prompt: "Make it less spicy." },
      { label: "Show alternatives", prompt: "Show me another option." },
      { label: "Compare options", prompt: "Compare these recommended dishes by price, rating, spice, and ETA." },
    ];
  }

  // General conversational narrowing (e.g., Genie asked Biryani vs Noodles vs Different).
  if (opts.cartItemCount > 0) {
    return [
      { label: "Preview my order", prompt: "Preview my current cart and total with all charges." },
      { label: "Change the restaurant", prompt: "Show me another open restaurant option." },
      { label: "Find something cheaper", prompt: "Find something cheaper matching my profile." },
    ];
  }

  return [
    { label: "Biryani", prompt: "Biryani" },
    { label: "Noodles", prompt: "Chinese noodles" },
    { label: "Something lighter", prompt: "Find something light and healthy matching my profile." },
  ];
}

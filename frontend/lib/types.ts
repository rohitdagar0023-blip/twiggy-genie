export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";
export type VegType = "veg" | "egg" | "nonveg";
export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Pune",
  "Chennai",
] as const;

export const CUISINES = [
  "South Indian",
  "North Indian",
  "Street Food",
  "Chinese",
  "Biryani",
  "Seafood",
  "Healthy",
  "Desserts",
] as const;

export const ALLERGENS = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;

export const DIETS: { value: DietType; label: string; description: string }[] = [
  { value: "veg", label: "Vegetarian", description: "Strictly veg dishes only" },
  { value: "jain", label: "Jain", description: "Veg and Jain-friendly dishes" },
  { value: "eggetarian", label: "Eggetarian", description: "Veg and egg dishes" },
  { value: "nonveg", label: "Non-Veg", description: "Veg, egg, and non-veg" },
];

export interface Address {
  id: string;
  label: string;
  address_line: string;
  city: string;
  lat: number | null;
  lng: number | null;
  is_default: boolean;
  created_at: string;
}

export interface UserProfile {
  diet: DietType;
  allergens: string[];
  city: string;
  default_budget: number | null;
}

export interface UserMe {
  id: string;
  email: string;
  full_name: string;
  role: string;
  profile: UserProfile;
  addresses: Address[];
  default_address: Address | null;
}

export interface AuthTokenResponse {
  token: string;
  token_type: string;
  expires_at: string;
  user: UserMe;
}

export interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  description_is_untrusted: boolean;
  injection_detected?: boolean;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  is_currently_open: boolean;
  availability_reason: string;
  price_band: number;
  distance_km: number | null;
  estimated_travel_minutes: number | null;
  available_dishes_count?: number | null;
}

export interface PublicCatalogPreviewResponse {
  city: string;
  open_count: number;
  total_restaurants: number;
  total_dishes: number;
  late_night_cities: string[];
  restaurants: RestaurantSummary[];
  dishes: Dish[];
}

export interface RestaurantListResponse {
  total: number;
  items: RestaurantSummary[];
}

export interface Dish {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  city: string;
  cuisine: string;
  restaurant_is_currently_open: boolean;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  allergen_notice: string | null;
  price: number;
  prep_minutes: number;
  rating: number;
  restaurant_rating?: number | null;
  distance_km: number | null;
  eta_minutes: number | null;
}

export interface RestaurantMenuResponse {
  restaurant: RestaurantSummary;
  applied_diet: string;
  enforced_excluded_allergens: string[];
  total_dishes: number;
  dishes: Dish[];
}

export interface DishListResponse {
  total: number;
  applied_diet: string;
  enforced_excluded_allergens: string[];
  items: Dish[];
}

export interface CartItemData {
  id: string;
  dish_id: string;
  dish_name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  allergen_notice: string | null;
  quantity: number;
  unit_price_snapshot: number;
  current_menu_price: number;
  price_changed: boolean;
  line_total: number;
  prep_minutes: number;
}

export interface CartResponse {
  cart_id: string | null;
  cart_version: number;
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_is_currently_open: boolean | null;
  items: CartItemData[];
  item_count: number;
  subtotal_amount: number;
  distance_km: number | null;
  eta_minutes: number | null;
  warnings: string[];
}

export interface OrderPreviewResponse {
  restaurant_id: string;
  restaurant_name: string;
  delivery_address: string;
  address_id: string | null;
  cart_version: number;
  items: CartItemData[];
  subtotal_amount: number;
  delivery_fee: number;
  packaging_fee: number;
  tax_amount: number;
  total_amount: number;
  distance_km: number | null;
  eta_minutes: number;
  profile_budget: number | null;
  within_budget: boolean | null;
  requires_budget_approval: boolean;
  requires_second_confirm: boolean;
  confirmations_required: number;
  confirmation_token: string;
  confirmation_id?: string;
  confirmation_expires_at: string;
  warnings: string[];
  allergen_notice: string | null;
}

export interface OrderItemData {
  id: string;
  dish_id: string;
  dish_name_snapshot: string;
  unit_price_snapshot: number;
  quantity: number;
  line_total: number;
}

export interface OrderEventData {
  id: string;
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface OrderResponse {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: OrderStatus;
  delivery_address_snapshot: string;
  subtotal_amount: number;
  total_amount: number;
  eta_minutes: number;
  created_at: string;
  updated_at: string;
  items: OrderItemData[];
  events: OrderEventData[];
}

export interface OrderListResponse {
  total: number;
  items: OrderResponse[];
}

export interface ToolTraceEntry {
  id: string;
  name: string;
  status: "running" | "done" | "error";
  inputSummary?: string;
  outputSummary?: string;
}

export type GenieTurnPhase =
  | "discovery"
  | "cart_building"
  | "awaiting_approval"
  | "awaiting_second_approval"
  | "post_order";

export interface DishRecommendation {
  dish: Dish;
  reasons: string[];
}

export interface GenieConversationState {
  phase: GenieTurnPhase;
  activeRestaurantId: string | null;
  activeRestaurantName: string | null;
  cartItemCount: number;
  cartSubtotal: number;
  budgetRemaining: number | null;
  lastReferencedDish: {
    id: string;
    name: string;
    restaurant_id: string;
    spice_level?: number;
  } | null;
  selectedDishIds: string[];
  shownDishIds: string[];
  awaitingConfirmation: boolean;
  requiresSecondConfirm: boolean;
  confirmationCount: number;
  previewTotal: number | null;
}

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolTraces?: ToolTraceEntry[];
  restaurants?: RestaurantSummary[];
  dishes?: Dish[];
  recommendations?: DishRecommendation[];
  preview?: OrderPreviewResponse;
  order?: OrderResponse;
  conversationState?: GenieConversationState;
  error?: string;
}

export type RecommendationCollection =
  | "smart"
  | "quick_bites"
  | "budget"
  | "jain"
  | "popular";

export interface RecommendedDishItem {
  dish: Dish;
  score: number;
  reasons: string[];
}

export interface RecommendationsResponse {
  collection: RecommendationCollection;
  city: string;
  applied_diet: string;
  enforced_excluded_allergens: string[];
  budget_cap_inr: number | null;
  total: number;
  items: RecommendedDishItem[];
  popular_restaurants: RestaurantSummary[];
}

export interface SmartComboItem {
  combo_id: string;
  restaurant_id: string;
  restaurant_name: string;
  cuisine: string;
  city: string;
  items: Dish[];
  combined_price: number;
  eta_minutes: number;
  within_budget: boolean | null;
  reasons: string[];
}

export interface SmartCombosResponse {
  city: string;
  applied_diet: string;
  enforced_excluded_allergens: string[];
  budget_cap_inr: number | null;
  total: number;
  items: SmartComboItem[];
}

export interface CartSuggestionsResponse {
  restaurant_id: string | null;
  restaurant_name: string | null;
  budget_remaining_inr: number | null;
  total: number;
  items: RecommendedDishItem[];
}

export interface SkippedReorderItem {
  dish_id: string;
  dish_name: string;
  reason: string;
}

export interface ReorderResponse {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  added_count: number;
  skipped_items: SkippedReorderItem[];
  cart: CartResponse;
}

export interface ChatThread {
  id: string;
  title: string;
  createdAt: string;
  messages: ChatMessageItem[];
}

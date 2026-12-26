import { API_BASE_URL } from "./config.ts";
import type {
  Address,
  AuthTokenResponse,
  CartResponse,
  CartSuggestionsResponse,
  DietType,
  DishListResponse,
  OrderListResponse,
  OrderPreviewResponse,
  OrderResponse,
  PublicCatalogPreviewResponse,
  RecommendationCollection,
  RecommendationsResponse,
  ReorderResponse,
  RestaurantListResponse,
  RestaurantMenuResponse,
  RestaurantSummary,
  SmartCombosResponse,
  UserMe,
} from "./types.ts";

export interface HealthStatus {
  status: string;
  environment: string;
  database: string;
  mcp_endpoint: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "api_error") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string | null; timeoutMs?: number } = {},
): Promise<T> {
  const { token, headers, timeoutMs = 20000, signal: callerSignal, ...rest } = options;
  const finalHeaders = new Headers(headers);
  finalHeaders.set("Accept", "application/json");
  if (rest.body && !finalHeaders.has("Content-Type")) {
    finalHeaders.set("Content-Type", "application/json");
  }
  if (token) {
    finalHeaders.set("Authorization", `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort("timeout"), timeoutMs);
  const onCallerAbort = () => controller.abort("caller");
  if (callerSignal) {
    if (callerSignal.aborted) {
      clearTimeout(timeoutId);
      throw new ApiError("Request cancelled.", 0, "aborted");
    }
    callerSignal.addEventListener("abort", onCallerAbort, { once: true });
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: finalHeaders,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch {
    if (controller.signal.aborted && controller.signal.reason === "timeout") {
      throw new ApiError(
        "Twiggy backend took too long to respond. Please try again in a moment.",
        0,
        "timeout",
      );
    }
    if (callerSignal?.aborted) {
      throw new ApiError("Request cancelled.", 0, "aborted");
    }
    throw new ApiError(
      `Cannot reach Twiggy backend at ${API_BASE_URL}. Confirm the API server is running.`,
      0,
      "network_error",
    );
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener("abort", onCallerAbort);
  }

  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`;
    let code = `http_${response.status}`;
    try {
      const body = (await response.json()) as {
        detail?: string | { code?: string; message?: string } | { msg?: string }[];
      };
      if (typeof body.detail === "string") {
        message = body.detail;
      } else if (Array.isArray(body.detail)) {
        if (body.detail[0]?.msg) message = body.detail[0].msg;
      } else if (body.detail && typeof body.detail === "object") {
        if (body.detail.message) message = body.detail.message;
        if (body.detail.code) code = body.detail.code;
      }
    } catch {
      // keep default HTTP error message
    }
    throw new ApiError(message, response.status, code);
  }

  return (await response.json()) as T;
}

export async function fetchBackendHealth(signal?: AbortSignal): Promise<HealthStatus> {
  return request<HealthStatus>("/health", { method: "GET", signal });
}

// Auth
export async function loginRequest(email: string, password: string): Promise<AuthTokenResponse> {
  return request<AuthTokenResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function signupRequest(payload: {
  email: string;
  password: string;
  full_name?: string;
  city: string;
  delivery_address: string;
  lat?: number | null;
  lng?: number | null;
  diet: DietType;
  allergens: string[];
  default_budget?: number | null;
}): Promise<AuthTokenResponse> {
  return request<AuthTokenResponse>("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function logoutRequest(token: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>("/api/auth/logout", {
    method: "POST",
    token,
  });
}

export async function getMe(token: string): Promise<UserMe> {
  return request<UserMe>("/api/auth/me", { method: "GET", token });
}

export async function updateMe(
  token: string,
  payload: {
    full_name?: string;
    city?: string;
    diet?: DietType;
    allergens?: string[];
    default_budget?: number | null;
    delivery_address?: string;
    lat?: number | null;
    lng?: number | null;
  },
): Promise<UserMe> {
  return request<UserMe>("/api/auth/me", {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export async function createAddress(
  token: string,
  payload: {
    label: string;
    address_line: string;
    city: string;
    lat?: number | null;
    lng?: number | null;
    is_default?: boolean;
  },
): Promise<Address> {
  return request<Address>("/api/auth/addresses", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export async function fetchPublicCatalogPreview(
  params: {
    city?: string;
    cuisine?: string;
    q?: string;
    min_rating?: number;
    max_price?: number;
    only_open?: boolean;
    limit?: number;
  } = {},
): Promise<PublicCatalogPreviewResponse> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<PublicCatalogPreviewResponse>(`/api/catalog/public-preview${suffix}`, {
    method: "GET",
  });
}

// Catalog
export async function fetchRestaurants(
  token: string,
  params: Record<string, string | number | boolean | undefined> = {},
): Promise<RestaurantListResponse> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<RestaurantListResponse>(`/api/restaurants${suffix}`, { method: "GET", token });
}

export async function fetchRestaurantDetail(
  token: string,
  restaurantId: string,
): Promise<RestaurantSummary> {
  return request<RestaurantSummary>(`/api/restaurants/${encodeURIComponent(restaurantId)}`, {
    method: "GET",
    token,
  });
}

export async function fetchRestaurantMenu(
  token: string,
  restaurantId: string,
  params: Record<string, string | number | boolean | undefined> = {},
): Promise<RestaurantMenuResponse> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<RestaurantMenuResponse>(
    `/api/restaurants/${encodeURIComponent(restaurantId)}/menu${suffix}`,
    { method: "GET", token },
  );
}

export async function fetchDishes(
  token: string,
  params: Record<string, string | number | boolean | undefined> = {},
): Promise<DishListResponse> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<DishListResponse>(`/api/dishes${suffix}`, { method: "GET", token });
}

// Cart
export async function fetchCart(token: string): Promise<CartResponse> {
  return request<CartResponse>("/api/cart", { method: "GET", token });
}

export async function addCartItem(
  token: string,
  payload: { dish_id: string; quantity?: number; replace_cart?: boolean },
): Promise<CartResponse> {
  return request<CartResponse>("/api/cart/items", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export async function updateCartItemQty(
  token: string,
  itemId: string,
  quantity: number,
): Promise<CartResponse> {
  return request<CartResponse>(`/api/cart/items/${encodeURIComponent(itemId)}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ quantity }),
  });
}

export async function removeCartItemById(token: string, itemId: string): Promise<CartResponse> {
  return request<CartResponse>(`/api/cart/items/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
    token,
  });
}

// Orders
export async function previewOrderRequest(
  token: string,
  addressId?: string,
): Promise<OrderPreviewResponse> {
  return request<OrderPreviewResponse>("/api/orders/preview", {
    method: "POST",
    token,
    body: JSON.stringify(addressId ? { address_id: addressId } : {}),
  });
}

export async function placeOrderRequest(
  token: string,
  payload: {
    confirmation_token: string;
    confirmed: boolean;
    second_confirmed?: boolean;
    budget_override_approved?: boolean;
  },
): Promise<OrderResponse> {
  return request<OrderResponse>("/api/orders", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export async function fetchOrders(token: string): Promise<OrderListResponse> {
  return request<OrderListResponse>("/api/orders", { method: "GET", token });
}

export async function fetchOrderById(
  token: string,
  orderId: string,
  syncStatus = true,
): Promise<OrderResponse> {
  return request<OrderResponse>(
    `/api/orders/${encodeURIComponent(orderId)}?sync_status=${syncStatus}`,
    { method: "GET", token },
  );
}

export async function advanceOrderStatus(token: string, orderId: string): Promise<OrderResponse> {
  return request<OrderResponse>(`/api/orders/${encodeURIComponent(orderId)}/advance`, {
    method: "POST",
    token,
  });
}

export async function cancelOrderRequest(
  token: string,
  orderId: string,
  reason?: string,
): Promise<OrderResponse> {
  return request<OrderResponse>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: "POST",
    token,
    body: JSON.stringify(reason ? { reason } : {}),
  });
}

// Discovery, Smart Combos, Complement Your Cart, Reorder & Analytics
export async function fetchRecommendations(
  token: string,
  params: {
    collection?: RecommendationCollection;
    city?: string;
    cuisine?: string;
    max_price?: number;
    limit?: number;
  } = {},
): Promise<RecommendationsResponse> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<RecommendationsResponse>(`/api/recommendations${suffix}`, {
    method: "GET",
    token,
  });
}

export async function fetchSmartCombos(
  token: string,
  params: {
    city?: string;
    cuisine?: string;
    max_budget?: number;
    limit?: number;
  } = {},
): Promise<SmartCombosResponse> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<SmartCombosResponse>(`/api/combos${suffix}`, {
    method: "GET",
    token,
  });
}

export async function fetchCartSuggestions(
  token: string,
  limit = 3,
): Promise<CartSuggestionsResponse> {
  return request<CartSuggestionsResponse>(`/api/cart/suggestions?limit=${limit}`, {
    method: "GET",
    token,
  });
}

export async function reorderOrderRequest(
  token: string,
  orderId: string,
  replaceCart = true,
): Promise<ReorderResponse> {
  return request<ReorderResponse>(`/api/orders/${encodeURIComponent(orderId)}/reorder`, {
    method: "POST",
    token,
    body: JSON.stringify({ replace_cart: replaceCart }),
  });
}

export async function trackEventRequest(
  token: string,
  payload: {
    event_name: string;
    source?: "web" | "chat";
    session_id?: string;
    properties?: Record<string, string | number | boolean | null>;
  },
): Promise<{ ok: boolean; event_id: string | null }> {
  return request<{ ok: boolean; event_id: string | null }>("/api/analytics/events", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

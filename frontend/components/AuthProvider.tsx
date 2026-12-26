"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  addCartItem,
  ApiError,
  fetchCart,
  getMe,
  logoutRequest,
  removeCartItemById,
  updateCartItemQty,
} from "@/lib/api";
import type { CartResponse, UserMe } from "@/lib/types";

const TOKEN_STORAGE_KEY = "twiggy_genie_token";

const EMPTY_CART: CartResponse = {
  cart_id: null,
  cart_version: 1,
  restaurant_id: null,
  restaurant_name: null,
  restaurant_is_currently_open: null,
  items: [],
  item_count: 0,
  subtotal_amount: 0,
  distance_km: null,
  eta_minutes: null,
  warnings: [],
};

interface AuthContextValue {
  token: string | null;
  user: UserMe | null;
  authLoading: boolean;
  authError: string | null;
  cart: CartResponse;
  cartLoading: boolean;
  cartError: string | null;
  setSession: (token: string, user: UserMe) => void;
  clearSession: () => void;
  refreshUser: () => Promise<void>;
  refreshCart: () => Promise<void>;
  addToCart: (dishId: string, quantity?: number, replaceCart?: boolean) => Promise<void>;
  updateCartQty: (itemId: string, quantity: number) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  clearCartError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserMe | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartResponse>(EMPTY_CART);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);

  const clearSession = useCallback(() => {
    const activeToken =
      token ??
      (() => {
        try {
          return localStorage.getItem(TOKEN_STORAGE_KEY);
        } catch {
          return null;
        }
      })();
    if (activeToken) {
      void logoutRequest(activeToken).catch(() => {});
    }
    setToken(null);
    setUser(null);
    setCart(EMPTY_CART);
    setAuthError(null);
    setCartError(null);
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    void fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
  }, [token]);

  const refreshCart = useCallback(async (explicitToken?: string | null) => {
    const activeToken = explicitToken ?? token;
    if (!activeToken) {
      setCart(EMPTY_CART);
      return;
    }
    setCartLoading(true);
    try {
      const nextCart = await fetchCart(activeToken);
      setCart(nextCart);
      setCartError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        return;
      }
      setCartError(err instanceof Error ? err.message : "Failed to load cart");
    } finally {
      setCartLoading(false);
    }
  }, [token, clearSession]);

  const refreshUser = useCallback(async (explicitToken?: string | null) => {
    const activeToken = explicitToken ?? token;
    if (!activeToken) return;
    try {
      const me = await getMe(activeToken);
      setUser(me);
      setAuthError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        return;
      }
      setAuthError(err instanceof Error ? err.message : "Failed to load user profile");
    }
  }, [token, clearSession]);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      saved = null;
    }

    if (!saved) {
      setAuthLoading(false);
      return;
    }

    setToken(saved);
    // Ensure server-side HttpOnly session cookie stays synchronized for /api/chat & MCP.
    void fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: saved }),
    }).catch(() => {});
    Promise.all([getMe(saved), fetchCart(saved)])
      .then(([me, nextCart]) => {
        setUser(me);
        setCart(nextCart);
        setAuthError(null);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          clearSession();
        } else {
          setAuthError(err instanceof Error ? err.message : "Backend unavailable");
        }
      })
      .finally(() => setAuthLoading(false));
  }, [clearSession]);

  const setSession = useCallback(
    (nextToken: string, nextUser: UserMe) => {
      setToken(nextToken);
      setUser(nextUser);
      setAuthError(null);
      try {
        localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
      } catch {
        // ignore storage errors
      }
      // Mirror bearer token into a secure HttpOnly server-side cookie for /api/chat & MCP.
      void fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: nextToken }),
      }).catch(() => {});
      void refreshCart(nextToken);
    },
    [refreshCart],
  );

  const addToCart = useCallback(
    async (dishId: string, quantity = 1, replaceCart = false) => {
      if (!token) {
        setCartError("Please sign in to add items to your cart.");
        throw new Error("Sign in required");
      }
      setCartLoading(true);
      setCartError(null);
      try {
        await addCartItem(token, {
          dish_id: dishId,
          quantity,
          replace_cart: replaceCart,
        });
        // Re-sync with authoritative backend cart (mirrors MCP view_cart)
        const syncedCart = await fetchCart(token);
        setCart(syncedCart);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not add item to cart";
        setCartError(msg);
        throw err;
      } finally {
        setCartLoading(false);
      }
    },
    [token],
  );

  const updateCartQty = useCallback(
    async (itemId: string, quantity: number) => {
      if (!token) return;
      setCartLoading(true);
      setCartError(null);
      try {
        await updateCartItemQty(token, itemId, quantity);
        // Re-sync with authoritative backend cart (mirrors MCP view_cart)
        const syncedCart = await fetchCart(token);
        setCart(syncedCart);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not update quantity";
        setCartError(msg);
        throw err;
      } finally {
        setCartLoading(false);
      }
    },
    [token],
  );

  const removeFromCart = useCallback(
    async (itemId: string) => {
      if (!token) return;
      setCartLoading(true);
      setCartError(null);
      try {
        await removeCartItemById(token, itemId);
        // Re-sync with authoritative backend cart (mirrors MCP view_cart)
        const syncedCart = await fetchCart(token);
        setCart(syncedCart);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not remove item";
        setCartError(msg);
        throw err;
      } finally {
        setCartLoading(false);
      }
    },
    [token],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      authLoading,
      authError,
      cart,
      cartLoading,
      cartError,
      setSession,
      clearSession,
      refreshUser: () => refreshUser(),
      refreshCart: () => refreshCart(),
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCartError: () => setCartError(null),
    }),
    [
      token,
      user,
      authLoading,
      authError,
      cart,
      cartLoading,
      cartError,
      setSession,
      clearSession,
      refreshUser,
      refreshCart,
      addToCart,
      updateCartQty,
      removeFromCart,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider />");
  }
  return ctx;
}

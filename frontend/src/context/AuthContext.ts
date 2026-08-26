import { createContext, useContext } from "react";
import type { Merchant } from "../types/index.types";

interface AuthContextValue {
  merchant: Merchant | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isError: boolean;
  setHasToken: (value: boolean) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error("useAuth must be used inside AuthContext.Provider");
  }

  return ctx;
}

export function useMerchant() {
  const merchant = useAuth().merchant;

  if (!merchant) {
    throw new Error(
      "useMerchant must be used when a merchant is authenticated",
    );
  }
  return merchant;
}

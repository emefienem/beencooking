import { createContext, useContext } from "react";
import type { Merchant } from "../types/index.types";

export const AuthContext = createContext<Merchant | null>(null);

export function useMerchant() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useMerchant must be used inside AuthContext.Provider");
  }
  return ctx;
}

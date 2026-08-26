import { useMemo, useState } from "react";
import { AuthContext } from "./AuthContext";
import { useAuthQuery } from "@/queries/useAuthQuery";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [hasToken, setHasToken] = useState(
    () => !!localStorage.getItem("access_token"),
  );

  const { data: merchant, isLoading, isError } = useAuthQuery(hasToken);

  const value = useMemo(
    () => ({
      merchant: merchant ?? null,
      isAuthenticated: hasToken && !!merchant && !isError,
      isLoading,
      isError,
      setHasToken,
    }),
    [hasToken, merchant, isLoading, isError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

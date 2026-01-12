import { useQuery } from "@tanstack/react-query";
import api from "../api/client";

export function useAuthQuery() {
  const hasToken = !!localStorage.getItem("access_token");
  return useQuery({
    queryKey: ["auth", "me"],
    queryFn: api.getMerchant,
    staleTime: 1000 * 60 * 5,
    retry: false,
    enabled: hasToken, // only runs when we have a token
  });
}

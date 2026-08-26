import { useQuery } from "@tanstack/react-query";
import api from "../api/client";

export function useAuthQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["auth", "me"],
    queryFn: api.getMerchant,
    staleTime: 1000 * 60 * 5,
    retry: false,
    enabled,
  });
}

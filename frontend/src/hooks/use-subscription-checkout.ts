import { useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import api from "@/api/client";
import type {
  Environment,
  PrepareSubscriptionData,
  PrepareSubscriptionResponse,
  SubscriptionPlan,
} from "@/types/index.types";
import { getOrCreateIdempotencyKey } from "@/utils/helper";

interface UseSubscriptionCheckoutArgs {
  planId: string | undefined;
  env: string | undefined;
}

function isEnvironment(value: string | undefined): value is Environment {
  return value === "test" || value === "live";
}

export function useSubscriptionCheckout({
  planId,
  env,
}: UseSubscriptionCheckoutArgs) {
  const validEnvironment = isEnvironment(env);

  const environment: Environment | undefined = validEnvironment
    ? env
    : undefined;

  useEffect(() => {
    if (!environment) return;

    api.setEnvironmentDirect(environment);
  }, [environment]);

  const {
    data: plan,
    isLoading: loadingPlan,
    error: planError,
  } = useQuery<SubscriptionPlan>({
    queryKey: ["subscription-plan", planId, environment],

    queryFn: async () => {
      if (!planId) throw new Error("Subscription plan ID is required");
      if (!environment) throw new Error("Invalid subscription environment");

      const response = await api.getPlan(planId);
      return response.data.data;
    },

    enabled: Boolean(planId) && Boolean(environment),
  });

  const storageKey = `prepare-subscription:${planId}`;
  const prepareMutation = useMutation<
    PrepareSubscriptionResponse,
    Error,
    PrepareSubscriptionData
  >({
    mutationFn: async (input) => {
      if (!planId) throw new Error("Subscription plan ID is required");
      if (!environment) throw new Error("Invalid subscription environment");
      const idempotencyKey = getOrCreateIdempotencyKey(storageKey);
      const response = await api.prepareSubscription(
        planId,
        input,
        idempotencyKey,
      );
      return response.data.data;
    },
  });

  return {
    plan,
    loadingPlan,
    planError,
    environment,
    prepareSubscription: prepareMutation.mutateAsync,
    isPreparing: prepareMutation.isPending,
    prepareError: prepareMutation.error,
    preparedSubscription: prepareMutation.data ?? null,
    resetPreparation: prepareMutation.reset,
  };
}

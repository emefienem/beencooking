"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import api from "../../api/client";
import { IS_DEMO } from "@/config/app";

interface ProviderSettings {
  providerRoutingMode: "AUTOMATIC" | "MANUAL";
  preferredProvider: "STRIPE" | "ADYEN" | null;
  enabledProviders: ("STRIPE" | "ADYEN")[];
  adyenMerchantAccount: string | null;
  availableProviders: ("STRIPE" | "ADYEN")[];
}

const PROVIDER_LABEL: Record<string, string> = {
  STRIPE: "Stripe",
  ADYEN: "Adyen",
};

export default function ProviderRoutingSettings() {
  const queryClient = useQueryClient();

  const demoSettings: ProviderSettings = {
    providerRoutingMode: "AUTOMATIC",
    preferredProvider: null,
    enabledProviders: ["STRIPE", "ADYEN"],
    adyenMerchantAccount: "demo",
    availableProviders: ["STRIPE", "ADYEN"],
  };

  const { data, isLoading, error } = useQuery<{ data: ProviderSettings }>({
    queryKey: ["merchant-provider-settings"],

    queryFn: async () => {
      const result = await api.getProviderSettings();
      console.log("provider settings result:", result);
      return result;
    },
    enabled: !IS_DEMO,
  });

  const [pendingEnabled, setPendingEnabled] = useState<string[] | null>(null);
  const [pendingMode, setPendingMode] = useState<string | null>(null);
  const [pendingPreferred, setPendingPreferred] = useState<string | null>(null);
  const settings = IS_DEMO ? demoSettings : data?.data;
  const enabledProviders = pendingEnabled ?? settings?.enabledProviders ?? [];
  const routingMode =
    pendingMode ?? settings?.providerRoutingMode ?? "AUTOMATIC";
  const preferredProvider =
    pendingPreferred !== null
      ? pendingPreferred
      : (settings?.preferredProvider ?? "");

  const mutation = useMutation({
    mutationFn: (body: {
      providerRoutingMode?: string;
      preferredProvider?: string | null;
      enabledProviders?: string[];
    }) => api.updateProviderSettings(body),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["merchant-provider-settings"],
      });

      setPendingEnabled(null);
      setPendingMode(null);
      setPendingPreferred(null);

      toast.success("Provider settings updated");
    },

    onError: (err: any) => {
      toast.error(
        err?.response?.data?.error ||
          err?.message ||
          "Failed to update settings",
      );
    },
  });

  if (IS_DEMO) {
    const demoEnabledProviders =
      pendingEnabled ?? demoSettings.enabledProviders;

    const demoRoutingMode = pendingMode ?? demoSettings.providerRoutingMode;

    const demoPreferredProvider =
      pendingPreferred !== null
        ? pendingPreferred
        : (demoSettings.preferredProvider ?? "");

    const toggleDemoProvider = (provider: string, checked: boolean) => {
      const next = checked
        ? [...demoEnabledProviders, provider]
        : demoEnabledProviders.filter((p) => p !== provider);

      if (next.length === 0) {
        toast.error("At least one provider must stay enabled");
        return;
      }

      setPendingEnabled(next);

      toast.success("Demo provider settings updated");
    };

    const changeDemoMode = (mode: string) => {
      setPendingMode(mode);
      if (mode === "AUTOMATIC") {
        setPendingPreferred(null);
      }

      toast.success("Demo routing mode updated");
    };

    const changeDemoPreferred = (provider: string) => {
      setPendingPreferred(provider);
      setPendingMode("MANUAL");

      toast.success("Demo preferred provider updated");
    };

    return (
      <Card className="rounded-2xl border-border">
        <CardContent className="space-y-6 p-6">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-base font-semibold text-foreground">
                Payment providers
              </h3>

              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                DEMO
              </span>
            </div>

            <p className="mt-1 text-sm text-muted-foreground">
              Explore how EBINUM can route payments between multiple providers.
            </p>
          </div>

          <div className="rounded-lg bg-accent/50 p-3">
            <p className="text-xs text-muted-foreground">
              Provider settings are simulated in the demo environment. No real
              Stripe or Adyen configuration is changed.
            </p>
          </div>

          <div className="space-y-3">
            {demoSettings.availableProviders.map((provider) => (
              <div
                key={provider}
                className="flex items-center justify-between rounded-xl border border-border px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {PROVIDER_LABEL[provider]}
                  </p>

                  <p className="text-xs text-muted-foreground">
                    Available in demo mode
                  </p>
                </div>

                <Switch
                  checked={demoEnabledProviders.includes(provider)}
                  onCheckedChange={(checked) =>
                    toggleDemoProvider(provider, checked)
                  }
                />
              </div>
            ))}
          </div>

          {demoEnabledProviders.length > 1 && (
            <div className="space-y-3 border-t border-border pt-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Routing mode
                </label>

                <Select value={demoRoutingMode} onValueChange={changeDemoMode}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>

                  <SelectContent>
                    <SelectItem value="AUTOMATIC">
                      Automatic — EBINUM picks
                    </SelectItem>

                    <SelectItem value="MANUAL">
                      Manual — I choose a preferred provider
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {demoRoutingMode === "MANUAL" && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                    Preferred provider
                  </label>

                  <Select
                    value={demoPreferredProvider || undefined}
                    onValueChange={changeDemoPreferred}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a provider" />
                    </SelectTrigger>

                    <SelectContent>
                      {demoEnabledProviders.map((provider) => (
                        <SelectItem key={provider} value={provider}>
                          {PROVIDER_LABEL[provider]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (isLoading || !settings) {
    return (
      <Card className="rounded-2xl border-border">
        <CardContent className="p-6 text-sm text-muted-foreground">
          Loading provider settings…
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="rounded-2xl border-border">
        <CardContent className="p-6 text-sm text-red-600">
          Could not load provider settings.
        </CardContent>
      </Card>
    );
  }

  const toggleProvider = (provider: string, checked: boolean) => {
    const next = checked
      ? [...enabledProviders, provider]
      : enabledProviders.filter((p) => p !== provider);

    if (next.length === 0) {
      toast.error("At least one provider must stay enabled");
      return;
    }

    setPendingEnabled(next);

    mutation.mutate({
      enabledProviders: next,
    });
  };

  const changeMode = (mode: string) => {
    setPendingMode(mode);

    if (mode === "AUTOMATIC") {
      mutation.mutate({
        providerRoutingMode: mode,
      });
    }

    // MANUAL requires a preferredProvider too.
  };

  const changePreferred = (provider: string) => {
    setPendingPreferred(provider);

    mutation.mutate({
      providerRoutingMode: "MANUAL",
      preferredProvider: provider,
    });
  };

  return (
    <Card className="rounded-2xl border-border">
      <CardContent className="space-y-6 p-6">
        <div>
          <h3 className="font-display text-base font-semibold text-foreground">
            Payment providers
          </h3>

          <p className="mt-1 text-sm text-muted-foreground">
            Choose which payment providers process your transactions and how
            EBINUM routes between them.
          </p>
        </div>

        <div className="space-y-3">
          {settings.availableProviders.length === 0 && (
            <p className="text-sm italic text-muted-foreground">
              No payment providers are currently available. Contact support.
            </p>
          )}

          {settings.availableProviders.map((provider) => (
            <div
              key={provider}
              className="flex items-center justify-between rounded-xl border border-border px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium text-foreground">
                  {PROVIDER_LABEL[provider]}
                </p>

                {provider === "ADYEN" && !settings.adyenMerchantAccount && (
                  <p className="text-xs text-muted-foreground">
                    Adyen account not yet linked — contact support to enable
                  </p>
                )}
              </div>

              <Switch
                checked={enabledProviders.includes(provider)}
                disabled={
                  mutation.isPending ||
                  (provider === "ADYEN" && !settings.adyenMerchantAccount)
                }
                onCheckedChange={(checked) => toggleProvider(provider, checked)}
              />
            </div>
          ))}
        </div>

        {enabledProviders.length > 1 && (
          <div className="space-y-3 border-t border-border pt-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Routing mode
              </label>

              <Select value={routingMode} onValueChange={changeMode}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="AUTOMATIC">
                    Automatic — EBINUM picks
                  </SelectItem>

                  <SelectItem value="MANUAL">
                    Manual — I choose a preferred provider
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {routingMode === "MANUAL" && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Preferred provider
                </label>

                <Select
                  value={preferredProvider || undefined}
                  onValueChange={changePreferred}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a provider" />
                  </SelectTrigger>

                  <SelectContent>
                    {enabledProviders.map((provider) => (
                      <SelectItem key={provider} value={provider}>
                        {PROVIDER_LABEL[provider]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

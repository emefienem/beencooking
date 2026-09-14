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

  // const { data, isLoading } = useQuery<{ data: ProviderSettings }>({
  //   queryKey: ["merchant-provider-settings"],
  //   queryFn: () => api.getProviderSettings(),
  // });

  const { data, isLoading, error } = useQuery<{ data: ProviderSettings }>({
    queryKey: ["merchant-provider-settings"],
    queryFn: async () => {
      const result = await api.getProviderSettings();
      console.log("provider settings result:", result);
      return result;
    },
  });

  console.log({ isLoading, error, data });
  const [pendingEnabled, setPendingEnabled] = useState<string[] | null>(null);
  const [pendingMode, setPendingMode] = useState<string | null>(null);
  const [pendingPreferred, setPendingPreferred] = useState<string | null>(null);

  const settings = data?.data;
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

  if (isLoading || !settings) {
    return (
      <Card className="rounded-2xl border-border">
        <CardContent className="p-6 text-sm text-muted-foreground">
          Loading provider settings…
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
    mutation.mutate({ enabledProviders: next });
  };

  const changeMode = (mode: string) => {
    setPendingMode(mode);
    if (mode === "AUTOMATIC") {
      mutation.mutate({ providerRoutingMode: mode });
    }
    // MANUAL requires a preferredProvider too — wait for that select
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
      <CardContent className="p-6 space-y-6">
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
            <p className="text-sm text-muted-foreground italic">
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
                    {enabledProviders.map((p) => (
                      <SelectItem key={p} value={p}>
                        {PROVIDER_LABEL[p]}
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

// admin/components/ProviderKillSwitch.tsx
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { api } from "@/api/client";

interface ProviderStatus {
  provider: "STRIPE" | "ADYEN";
  enabled: boolean;
  registered: boolean;
}

export default function ProviderKillSwitch() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<ProviderStatus[]>({
    queryKey: ["admin-provider-status"],
    queryFn: () => api.getProviderStatus(),
  });

  const mutation = useMutation({
    mutationFn: ({
      provider,
      enabled,
    }: {
      provider: string;
      enabled: boolean;
    }) => api.toggleProvider(provider, enabled),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-provider-status"] });
      toast.success("Provider status updated");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to toggle provider");
    },
  });

  if (isLoading) return null;

  return (
    <Card className="rounded-2xl border-border">
      <CardContent className="p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-foreground">
            Payment provider controls
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Disabling a provider here immediately stops all merchants from
            routing new payments through it, regardless of their individual
            settings.
          </p>
        </div>

        <div className="space-y-3">
          {(data ?? []).map((p) => (
            <div
              key={p.provider}
              className="flex items-center justify-between rounded-xl border border-border px-4 py-3"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">
                  {p.provider}
                </span>
                {!p.registered && (
                  <Badge variant="outline" className="text-xs">
                    Not configured
                  </Badge>
                )}
              </div>
              <Switch
                checked={p.enabled}
                disabled={!p.registered || mutation.isPending}
                onCheckedChange={(checked) =>
                  mutation.mutate({ provider: p.provider, enabled: checked })
                }
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

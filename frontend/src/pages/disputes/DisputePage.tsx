import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Filter,
  Upload,
  Scale,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { SlideOver } from "@/components/SlideOver";
import api from "../../api/client";
import type { Dispute } from "@/types/index.types";

const STATUS_CONFIG: Record<
  Dispute["status"],
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    className: string;
  }
> = {
  OPEN: {
    label: "Open",
    icon: AlertTriangle,
    className: "bg-warning/15 text-warning-foreground",
  },
  MERCHANT_WON: {
    label: "Won",
    icon: CheckCircle2,
    className: "bg-success/12 text-success",
  },
  CUSTOMER_WON: {
    label: "Lost",
    icon: XCircle,
    className: "bg-destructive/12 text-destructive",
  },
};

function StatusBadge({ status }: { status: Dispute["status"] }) {
  const { label, icon: Icon, className } = STATUS_CONFIG[status];
  return (
    <Badge className={`${className} hover:${className} gap-1`}>
      <Icon className="h-3 w-3" />
      {label}
    </Badge>
  );
}

export default function DisputesPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "OPEN" | "MERCHANT_WON" | "CUSTOMER_WON"
  >("ALL");
  const [selectedDispute, setSelectedDispute] = useState<Dispute | null>(null);

  const { data, isLoading } = useQuery<Dispute[], Error>({
    queryKey: ["disputes", statusFilter],
    queryFn: () => api.getDisputes(statusFilter),
  });

  const disputes = data ?? [];

  const resolveMutation = useMutation({
    mutationFn: ({
      id,
      outcome,
    }: {
      id: string;
      outcome: "MERCHANT_WON" | "CUSTOMER_WON";
    }) => api.resolveDispute(id, outcome),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["disputes"] });
      setSelectedDispute(null);
      toast.success(
        variables.outcome === "MERCHANT_WON"
          ? "Dispute marked as won"
          : "Dispute marked as lost",
      );
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.error ||
          err?.message ||
          "Failed to resolve dispute",
      );
    },
  });

  const filteredDisputes =
    statusFilter === "ALL"
      ? disputes
      : disputes.filter((d) => d.status === statusFilter);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Disputes
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Review and respond to customer-initiated disputes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <Select
            value={statusFilter}
            onValueChange={(v: any) => setStatusFilter(v)}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Filter" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All</SelectItem>
              <SelectItem value="OPEN">Open</SelectItem>
              <SelectItem value="MERCHANT_WON">Won</SelectItem>
              <SelectItem value="CUSTOMER_WON">Lost</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : filteredDisputes.length === 0 ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-muted text-muted-foreground">
              <Scale className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-foreground">
              No disputes found
            </p>
            <p className="text-xs text-muted-foreground">
              Disputes will show up here as they come in.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filteredDisputes.map((dispute) => (
            <Card
              key={dispute.id}
              className="cursor-pointer rounded-2xl border-border transition hover:border-secondary/40 hover:shadow-sm"
              onClick={() => setSelectedDispute(dispute)}
            >
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-mono text-sm font-medium text-foreground">
                      {dispute.transactionId}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {dispute.reason}
                    </p>
                  </div>
                  <StatusBadge status={dispute.status} />
                </div>
                <div className="mt-2 flex justify-between text-sm text-muted-foreground">
                  <span>
                    Amount:{" "}
                    <span className="font-medium text-foreground">
                      {dispute.amount != null ? `€${dispute.amount}` : "—"}
                    </span>
                  </span>
                  <span>
                    {new Date(dispute.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <SlideOver
        open={!!selectedDispute}
        onClose={() => setSelectedDispute(null)}
        title="Dispute details"
        subtitle={selectedDispute?.transactionId}
        icon={Scale}
        footer={
          selectedDispute?.status === "OPEN" ? (
            <div className="flex gap-2">
              <Button
                disabled={resolveMutation.isPending}
                onClick={() =>
                  selectedDispute &&
                  resolveMutation.mutate({
                    id: selectedDispute.id,
                    outcome: "MERCHANT_WON",
                  })
                }
                className="flex-1"
              >
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Mark won
              </Button>
              <Button
                disabled={resolveMutation.isPending}
                variant="destructive"
                onClick={() =>
                  selectedDispute &&
                  resolveMutation.mutate({
                    id: selectedDispute.id,
                    outcome: "CUSTOMER_WON",
                  })
                }
                className="flex-1"
              >
                <XCircle className="mr-2 h-4 w-4" />
                Mark lost
              </Button>
            </div>
          ) : undefined
        }
      >
        {selectedDispute && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="mb-1 text-xs text-muted-foreground">
                  Transaction
                </p>
                <p className="font-mono text-foreground">
                  {selectedDispute.transactionId}
                </p>
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Status</p>
                <StatusBadge status={selectedDispute.status} />
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Reason</p>
                <p className="text-foreground">{selectedDispute.reason}</p>
              </div>
              {selectedDispute.amount != null && (
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Amount</p>
                  <p className="text-foreground">€{selectedDispute.amount}</p>
                </div>
              )}
              <div className="col-span-2">
                <p className="mb-1 text-xs text-muted-foreground">Created</p>
                <p className="text-foreground">
                  {new Date(selectedDispute.createdAt).toLocaleString()}
                </p>
              </div>
            </div>

            {selectedDispute.notes && (
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Notes</p>
                <p className="text-sm text-foreground">
                  {selectedDispute.notes}
                </p>
              </div>
            )}

            <div>
              <label className="mb-2 block text-xs font-medium text-muted-foreground">
                Evidence
              </label>
              <Button variant="outline" className="w-full">
                <Upload className="mr-2 h-4 w-4" />
                Upload evidence
              </Button>
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}

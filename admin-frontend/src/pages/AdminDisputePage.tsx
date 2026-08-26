import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Clock,
  Eye,
  CheckCircle2,
  XCircle,
  Filter,
  Scale,
  FileText,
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
import { api } from "../api/client";
import type { AdminDispute } from "../types/index.types";

type QueueFilter = "ALL" | "OPEN" | "RESPONSE_SUBMITTED" | "UNDER_REVIEW";
type EnvFilter = "ALL" | "LIVE" | "TEST";

const STATUS_CONFIG: Record<
  AdminDispute["status"],
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    className: string;
  }
> = {
  OPEN: {
    label: "Waiting for merchant",
    icon: AlertTriangle,
    className: "bg-warning/15 text-warning-foreground",
  },
  RESPONSE_SUBMITTED: {
    label: "Response submitted",
    icon: Clock,
    className: "bg-secondary/15 text-secondary-foreground",
  },
  UNDER_REVIEW: {
    label: "Under review",
    icon: Eye,
    className: "bg-secondary/20 text-secondary-foreground",
  },
  MERCHANT_WON: {
    label: "Merchant won",
    icon: CheckCircle2,
    className: "bg-success/12 text-success",
  },
  CUSTOMER_WON: {
    label: "Customer won",
    icon: XCircle,
    className: "bg-destructive/12 text-destructive",
  },
};

function StatusBadge({ status }: { status: AdminDispute["status"] }) {
  const config = STATUS_CONFIG[status];

  if (!config) {
    return (
      <Badge variant="outline" className="gap-1">
        {status}
      </Badge>
    );
  }

  const { label, icon: Icon, className } = config;

  return (
    <Badge className={`${className} gap-1`}>
      <Icon className="h-3 w-3" />
      {label}
    </Badge>
  );
}

export default function AdminDisputesPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<QueueFilter>("ALL");
  const [envFilter, setEnvFilter] = useState<EnvFilter>("ALL");
  const [selectedDispute, setSelectedDispute] = useState<AdminDispute | null>(
    null,
  );

  const { data: disputes, isLoading } = useQuery({
    queryKey: ["admin-disputes", statusFilter, envFilter],
    queryFn: () =>
      api.getDisputeQueue({
        status: statusFilter === "ALL" ? undefined : statusFilter,
        environment: envFilter === "ALL" ? undefined : envFilter,
        limit: 100,
      }),
  });

  const startReviewMutation = useMutation({
    mutationFn: (disputeId: string) => api.startDisputeReview(disputeId),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["admin-disputes"] });
      setSelectedDispute(updated);
      toast.success("Review started");
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.error || err?.message || "Failed to start review",
      );
    },
  });

  const resolveMutation = useMutation({
    mutationFn: ({
      id,
      outcome,
    }: {
      id: string;
      outcome: "MERCHANT_WON" | "CUSTOMER_WON";
    }) => api.resolveDispute(id, outcome),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["admin-disputes"] });
      setSelectedDispute(null);
      toast.success(
        variables.outcome === "MERCHANT_WON"
          ? "Dispute resolved — merchant wins"
          : "Dispute resolved — customer wins",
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

  const renderFooter = () => {
    if (!selectedDispute) return undefined;

    if (selectedDispute.status === "OPEN") {
      return (
        <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
          Waiting for the merchant to submit a response. No action available
          yet.
        </div>
      );
    }

    if (selectedDispute.status === "RESPONSE_SUBMITTED") {
      return (
        <Button
          disabled={startReviewMutation.isPending}
          onClick={() => startReviewMutation.mutate(selectedDispute.id)}
          className="w-full"
        >
          <Eye className="mr-2 h-4 w-4" />
          Start review
        </Button>
      );
    }

    if (selectedDispute.status === "UNDER_REVIEW") {
      return (
        <div className="flex gap-2">
          <Button
            disabled={resolveMutation.isPending}
            onClick={() =>
              resolveMutation.mutate({
                id: selectedDispute.id,
                outcome: "MERCHANT_WON",
              })
            }
            className="flex-1"
          >
            <CheckCircle2 className="mr-2 h-4 w-4" />
            Merchant wins
          </Button>
          <Button
            disabled={resolveMutation.isPending}
            variant="destructive"
            onClick={() =>
              resolveMutation.mutate({
                id: selectedDispute.id,
                outcome: "CUSTOMER_WON",
              })
            }
            className="flex-1"
          >
            <XCircle className="mr-2 h-4 w-4" />
            Customer wins
          </Button>
        </div>
      );
    }

    return undefined; // terminal states — no actions
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Dispute queue
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Review merchant responses and decide dispute outcomes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <Select value={envFilter} onValueChange={(v: any) => setEnvFilter(v)}>
            <SelectTrigger className="w-28">
              <SelectValue placeholder="Env" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All envs</SelectItem>
              <SelectItem value="LIVE">Live</SelectItem>
              <SelectItem value="TEST">Test</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={statusFilter}
            onValueChange={(v: any) => setStatusFilter(v)}
          >
            <SelectTrigger className="w-52">
              <SelectValue placeholder="Filter" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All open disputes</SelectItem>
              <SelectItem value="OPEN">Waiting for merchant</SelectItem>
              <SelectItem value="RESPONSE_SUBMITTED">
                Response submitted
              </SelectItem>
              <SelectItem value="UNDER_REVIEW">Under review</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : disputes && disputes.length === 0 ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-muted text-muted-foreground">
              <Scale className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-foreground">
              No disputes in this view
            </p>
            <p className="text-xs text-muted-foreground">
              The queue is clear — nothing needs attention right now.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {disputes?.map((dispute) => (
            <Card
              key={dispute.id}
              className="cursor-pointer rounded-2xl border-border transition hover:border-secondary/40 hover:shadow-sm"
              onClick={() => setSelectedDispute(dispute)}
            >
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {dispute.merchant?.businessName ?? dispute.merchantId}
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {dispute.transactionId}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {dispute.reason}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge status={dispute.status} />
                    <Badge variant="outline" className="text-xs">
                      {dispute.environment}
                    </Badge>
                  </div>
                </div>
                <div className="mt-2 flex justify-between text-sm text-muted-foreground">
                  <span>
                    Amount:{" "}
                    <span className="font-medium text-foreground">
                      {dispute.amount != null ? `€${dispute.amount}` : "—"}
                    </span>
                  </span>
                  <span>
                    Opened {new Date(dispute.createdAt).toLocaleDateString()}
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
        title="Dispute review"
        subtitle={selectedDispute?.merchant?.businessName}
        icon={Scale}
        footer={renderFooter()}
      >
        {selectedDispute && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Merchant</p>
                <p className="text-foreground">
                  {selectedDispute.merchant?.businessName}
                </p>
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Status</p>
                <StatusBadge status={selectedDispute.status} />
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">
                  Transaction
                </p>
                <p className="font-mono text-foreground">
                  {selectedDispute.transactionId}
                </p>
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">
                  Environment
                </p>
                <p className="text-foreground">{selectedDispute.environment}</p>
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
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Opened</p>
                <p className="text-foreground">
                  {new Date(selectedDispute.createdAt).toLocaleString()}
                </p>
              </div>
              {selectedDispute.respondedAt && (
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">
                    Responded
                  </p>
                  <p className="text-foreground">
                    {new Date(selectedDispute.respondedAt).toLocaleString()}
                  </p>
                </div>
              )}
            </div>

            <div className="border-t border-border pt-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <FileText className="h-3.5 w-3.5" />
                Merchant response
              </p>
              {selectedDispute.merchantResponse ? (
                <p className="whitespace-pre-wrap text-sm text-foreground">
                  {selectedDispute.merchantResponse}
                </p>
              ) : (
                <p className="text-sm italic text-muted-foreground">
                  Not submitted yet
                </p>
              )}
            </div>

            {selectedDispute.evidenceIds?.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  Evidence
                </p>
                <div className="space-y-1.5">
                  {selectedDispute.evidenceIds.map((id) => (
                    <div
                      key={id}
                      className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground"
                    >
                      <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                      {id}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedDispute.reviewStartedAt && (
              <p className="text-xs text-muted-foreground">
                Review started{" "}
                {new Date(selectedDispute.reviewStartedAt).toLocaleString()}
              </p>
            )}
          </div>
        )}
      </SlideOver>
    </div>
  );
}

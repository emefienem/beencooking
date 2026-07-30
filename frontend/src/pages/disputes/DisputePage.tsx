import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle,
  XCircle,
  AlertTriangle,
  // Loader2,
  Filter,
  Upload,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import api from "../../api/client";
import type { Dispute } from "@/types/index.types";
// import clsx from "clsx";

export default function DisputesPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "OPEN" | "MERCHANT_WON" | "CUSTOMER_WON"
  >("ALL");
  const [selectedDispute, setSelectedDispute] = useState<Dispute | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  // const [currentEnv, setCurrentEnv] = useState<string>("test");

  const { data, isLoading } = useQuery<Dispute[], Error>({
    queryKey: ["disputes", statusFilter],
    queryFn: () => api.getDisputes(statusFilter),
  });

  // useEffect(() => {
  //   if (data?.length) {
  //     setCurrentEnv(data[0].environment || "test");
  //   }
  // }, [data]);

  const disputes = data ?? [];

  const resolveMutation = useMutation({
    mutationFn: ({
      id,
      outcome,
    }: {
      id: string;
      outcome: "MERCHANT_WON" | "CUSTOMER_WON";
    }) => api.resolveDispute(id, outcome),

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["disputes"] });
      setResolvingId(null);
      setSelectedDispute(null);
    },
  });

  if (isLoading) {
    return (
      // <div className="flex items-center justify-center h-64">
      //   <Loader2 className="animate-spin" />
      // </div>
      <div className="p-10 flex justify-center">
        <RefreshCw className="animate-spin w-6 h-6 text-blue-600" />
      </div>
    );
  }

  // filter disputes client-side if needed
  const filteredDisputes =
    statusFilter === "ALL"
      ? disputes
      : disputes.filter((d: Dispute) => d.status === statusFilter);

  return (
    <div className="p-4 max-w-6xl mx-auto space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold">Disputes</h1>
        {/* <div
          className={clsx(
            "inline-flex items-center gap-2 px-4 py-2 rounded-lg mb-6",
            currentEnv === "live"
              ? "bg-green-100 text-green-800"
              : "bg-blue-100 text-blue-800"
          )}
        >
          <div
            className={clsx(
              "w-2 h-2 rounded-full",
              currentEnv === "live" ? "bg-green-600" : "bg-blue-600"
            )}
          />
          {currentEnv === "live" ? "Live Mode" : "Test Mode"}
        </div> */}

        <div className="flex gap-2 items-center">
          <Filter className="w-4 h-4" />
          <Select
            value={statusFilter}
            onValueChange={(v: any) => setStatusFilter(v)}
          >
            <SelectTrigger className="w-36">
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

      {filteredDisputes.length === 0 && (
        <Card>
          <CardContent className="p-6 text-center text-muted-foreground">
            No disputes found
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4">
        {filteredDisputes.map((dispute: Dispute) => (
          <Card
            key={dispute.id}
            className="rounded-2xl cursor-pointer hover:shadow"
            onClick={() => setSelectedDispute(dispute)}
          >
            <CardContent className="p-4 grid gap-2">
              <div className="flex justify-between">
                <div>
                  <p className="font-medium font-mono">
                    {dispute.transactionId}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {dispute.reason}
                  </p>
                </div>
                <StatusBadge status={dispute.status} />
              </div>
              <div className="text-sm flex justify-between">
                <span>Amount: €{dispute.amount ?? "—"}</span>
                <span>{new Date(dispute.createdAt).toLocaleDateString()}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <DisputeDrawer
        dispute={selectedDispute}
        onClose={() => setSelectedDispute(null)}
        onResolve={(outcome) => {
          if (!selectedDispute) return;
          setResolvingId(selectedDispute.id);
          resolveMutation.mutate({ id: selectedDispute.id, outcome });
        }}
        resolving={!!resolvingId}
      />
    </div>
  );
}

function DisputeDrawer({
  dispute,
  onClose,
  onResolve,
  resolving,
}: {
  dispute: Dispute | null;
  onClose: () => void;
  onResolve: (outcome: "MERCHANT_WON" | "CUSTOMER_WON") => void;
  resolving: boolean;
}) {
  if (!dispute) return null;

  return (
    <Dialog open={!!dispute} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Dispute Details</DialogTitle>
        </DialogHeader>

        <div className="space-y-2 text-sm">
          <p className="font-mono">
            <b>Transaction:</b> {dispute.transactionId}
          </p>
          <p>
            <b>Reason:</b> {dispute.reason}
          </p>
          <p>
            <b>Status:</b> {dispute.status}
          </p>
          {dispute.amount && (
            <p>
              <b>Amount:</b> €{dispute.amount}
            </p>
          )}
          <p>
            <b>Created:</b> {new Date(dispute.createdAt).toLocaleString()}
          </p>
        </div>

        {dispute.notes && (
          <div className="space-y-2">
            <label className="text-sm font-medium">Notes</label>
            <p className="text-sm text-muted-foreground">{dispute.notes}</p>
          </div>
        )}

        <div className="space-y-2">
          <label className="text-sm font-medium">Evidence</label>
          <Button variant="outline" className="w-full">
            <Upload className="w-4 h-4 mr-2" /> Upload Evidence
          </Button>
        </div>

        {dispute.status === "OPEN" && (
          <div className="flex gap-2 pt-4">
            <Button
              disabled={resolving}
              onClick={() => onResolve("MERCHANT_WON")}
              className="flex-1 cursor-pointer"
            >
              <CheckCircle className="w-4 h-4 mr-2" /> Mark Won
            </Button>
            <Button
              disabled={resolving}
              variant="destructive"
              onClick={() => onResolve("CUSTOMER_WON")}
              className="flex-1 cursor-pointer"
            >
              <XCircle className="w-4 h-4 mr-2" /> Mark Lost
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StatusBadge({ status }: { status: Dispute["status"] }) {
  if (status === "OPEN") {
    return (
      <span className="text-yellow-600 flex gap-1 items-center">
        <AlertTriangle className="w-4 h-4" /> Open
      </span>
    );
  }
  if (status === "MERCHANT_WON") {
    return (
      <span className="text-green-600 flex gap-1 items-center">
        <CheckCircle className="w-4 h-4" /> Won
      </span>
    );
  }
  return (
    <span className="text-red-600 flex gap-1 items-center">
      <XCircle className="w-4 h-4" /> Customer Won
    </span>
  );
}

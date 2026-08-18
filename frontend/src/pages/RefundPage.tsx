import { useEffect, useState } from "react";
import { Search, Filter, ArrowLeft, Receipt } from "lucide-react";
import { toast } from "sonner";
import api from "@/api/client";
import type {
  Refund,
  RefundListResponse,
  RefundStatus,
} from "@/types/index.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { SlideOver } from "@/components/SlideOver";

const STATUS_BADGE: Record<RefundStatus, string> = {
  SUCCEEDED: "bg-success/12 text-success",
  PENDING: "bg-warning/15 text-warning-foreground",
  FAILED: "bg-destructive/12 text-destructive",
};

function formatCurrency(amount: number, currency = "EUR") {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  }).format(amount);
}

export default function RefundsPage() {
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRefund, setSelectedRefund] = useState<Refund | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const [pagination, setPagination] = useState({
    total: 0,
    limit: 50,
    offset: 0,
  });
  const [filters, setFilters] = useState({
    status: "",
    transactionId: "",
    startDate: "",
    endDate: "",
  });

  useEffect(() => {
    loadRefunds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadRefunds = async (newFilters = filters, offset = 0) => {
    try {
      setLoading(true);
      const params: any = { ...newFilters, limit: pagination.limit, offset };
      Object.keys(params).forEach((k) => {
        if (!params[k]) delete params[k];
      });

      const response = await api.getRefunds(params);
      const data: RefundListResponse = response.data;

      setRefunds(data.refunds);
      setPagination({
        total: data.total,
        limit: data.limit,
        offset: data.offset,
      });
    } catch (err) {
      toast.error("Failed to load refunds");
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetails = async (id: string) => {
    try {
      const response = await api.getRefundById(id);
      setSelectedRefund(response.data);
    } catch {
      toast.error("Failed to fetch refund details");
    }
  };

  const canPrev = pagination.offset > 0;
  const canNext = pagination.offset + pagination.limit < pagination.total;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Refunds
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Track and review every refund issued to customers.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by transaction ID"
              value={filters.transactionId}
              onChange={(e) =>
                setFilters({ ...filters, transactionId: e.target.value })
              }
              onKeyDown={(e) => e.key === "Enter" && loadRefunds()}
              className="pl-9"
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="mr-2 h-3.5 w-3.5" />
            Filters
          </Button>
        </div>

        {showFilters && (
          <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-4">
            <Select
              value={filters.status || "ALL"}
              onValueChange={(v) =>
                setFilters({ ...filters, status: v === "ALL" ? "" : v })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All status</SelectItem>
                <SelectItem value="SUCCEEDED">Succeeded</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="FAILED">Failed</SelectItem>
              </SelectContent>
            </Select>

            <Input
              type="date"
              onChange={(e) =>
                setFilters({ ...filters, startDate: e.target.value })
              }
            />
            <Input
              type="date"
              onChange={(e) =>
                setFilters({ ...filters, endDate: e.target.value })
              }
            />

            <Button onClick={() => loadRefunds(filters, 0)}>
              Apply filters
            </Button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-card">
        {loading ? (
          <div className="space-y-3 p-6">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : refunds.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-muted text-muted-foreground">
              <Receipt className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-foreground">
              No refunds found
            </p>
            <p className="text-xs text-muted-foreground">
              Adjust your filters or check back later.
            </p>
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Refund</TableHead>
                  <TableHead>Transaction</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {refunds.map((r) => (
                  <TableRow key={r.id} className="hover:bg-accent/40">
                    <TableCell className="font-mono text-xs text-foreground">
                      {r.id}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {r.transactionId}
                    </TableCell>
                    <TableCell className="font-medium tabular-nums text-foreground">
                      {formatCurrency(r.amount, r.currency)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={`${STATUS_BADGE[r.status]} hover:${STATUS_BADGE[r.status]}`}
                      >
                        {r.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(r.createdAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="link"
                        size="sm"
                        onClick={() => handleViewDetails(r.id)}
                      >
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="flex items-center justify-between border-t border-border px-4 py-3">
              <p className="text-xs text-muted-foreground">
                Showing {pagination.offset + 1}–
                {Math.min(
                  pagination.offset + pagination.limit,
                  pagination.total,
                )}{" "}
                of {pagination.total}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!canPrev}
                  onClick={() =>
                    loadRefunds(filters, pagination.offset - pagination.limit)
                  }
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!canNext}
                  onClick={() =>
                    loadRefunds(filters, pagination.offset + pagination.limit)
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Details */}
      <SlideOver
        open={!!selectedRefund}
        onClose={() => setSelectedRefund(null)}
        title="Refund details"
        subtitle={selectedRefund?.id}
        icon={ArrowLeft}
      >
        {selectedRefund && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Amount</p>
                <p className="text-sm font-semibold text-foreground">
                  {formatCurrency(
                    selectedRefund.amount,
                    selectedRefund.currency,
                  )}
                </p>
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Status</p>
                <Badge className={STATUS_BADGE[selectedRefund.status]}>
                  {selectedRefund.status}
                </Badge>
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">
                  Transaction
                </p>
                <p className="font-mono text-sm text-foreground">
                  {selectedRefund.transactionId}
                </p>
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Created</p>
                <p className="text-sm text-foreground">
                  {new Date(selectedRefund.createdAt).toLocaleString()}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1 text-xs text-muted-foreground">Reason</p>
              <p className="text-sm text-foreground">{selectedRefund.reason}</p>
            </div>

            {selectedRefund.notes && (
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Notes</p>
                <p className="text-sm text-foreground">
                  {selectedRefund.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </SlideOver>
    </div>
  );
}

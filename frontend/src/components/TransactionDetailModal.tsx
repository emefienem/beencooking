import { useEffect, useState } from "react";
import { X, ExternalLink, Copy, CheckCircle } from "lucide-react";
import { formatMoney } from "@/utils/helper";
import CreateRefundModal from "./CreateRefundModal";
import PaymentEventTimeline from "./PaymentEventTimeline";

const TransactionDetailModal = ({ transaction, onClose, children }: any) => {
  const [copied, setCopied] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);

  // close on ESC key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  // prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, []);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const statusColors: Record<string, string> = {
    SUCCEEDED: "bg-success/12 text-success",
    FAILED: "bg-destructive/12 text-destructive",
    PENDING: "bg-warning/15 text-warning-foreground",
    PROCESSING: "bg-secondary/12 text-secondary",
    CANCELLED: "bg-muted text-muted-foreground",
    DISPUTED: "bg-warning/20 text-warning-foreground",
    REFUNDED: "bg-accent text-accent-foreground",
    PARTIALLY_REFUNDED: "bg-accent text-accent-foreground",
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/45 transition-opacity"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative min-h-screen flex items-center justify-center p-4">
        <div
          className="relative bg-card border border-border rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-border bg-surface">
            <div>
              <h2 className="font-display text-xl font-bold text-foreground">
                Transaction intelligence
              </h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                {new Date(transaction.createdAt).toLocaleString()}
              </p>
            </div>
            <button
              onClick={onClose}
              className="grid h-9 w-9 place-items-center hover:bg-accent rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          {/* Content - Scrollable */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Transaction Overview */}
            <div className="bg-card rounded-2xl border border-border p-6">
              <h3 className="font-display text-[15px] font-semibold text-foreground mb-4">
                Overview
              </h3>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-5">
                <div>
                  <div className="text-xs text-muted-foreground mb-1">
                    Transaction ID
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-sm font-medium text-foreground truncate">
                      {transaction.id}
                    </span>
                    <button
                      onClick={() => copyToClipboard(transaction.id)}
                      className="p-1 hover:bg-accent rounded transition-colors shrink-0"
                      title="Copy ID"
                    >
                      {copied ? (
                        <CheckCircle className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs text-muted-foreground mb-1">
                    Amount
                  </div>
                  <div className="text-xl font-display font-bold text-foreground tabular-nums">
                    {formatMoney(transaction.currency, transaction.amount)}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-muted-foreground mb-1">
                    Status
                  </div>
                  <span
                    className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold ${
                      statusColors[transaction.status] ||
                      "bg-muted text-muted-foreground"
                    }`}
                  >
                    {transaction.status}
                  </span>
                </div>

                <div>
                  <div className="text-xs text-muted-foreground mb-1">
                    Payment method
                  </div>
                  <div className="font-medium text-foreground text-sm">
                    {transaction.paymentMethod}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-muted-foreground mb-1">Fee</div>
                  <div className="font-medium text-foreground text-sm tabular-nums">
                    {formatMoney(transaction.currency, transaction.fee)}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-muted-foreground mb-1">
                    Net amount
                  </div>
                  <div className="font-medium text-foreground text-sm tabular-nums">
                    {formatMoney(transaction.currency, transaction.netAmount)}
                  </div>
                </div>
              </div>

              {/* Payment Method Details */}
              {transaction.paymentMethod === "CARD" &&
                transaction.cardLast4 && (
                  <div className="mt-4 pt-4 border-t border-border">
                    <div className="text-xs text-muted-foreground mb-2">
                      Card details
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-medium text-foreground">
                        {transaction.cardBrand}
                      </span>
                      <span className="text-muted-foreground">••••</span>
                      <span className="font-mono text-foreground">
                        {transaction.cardLast4}
                      </span>
                    </div>
                  </div>
                )}

              {transaction.paymentMethod === "BANK_TRANSFER" &&
                transaction.senderAccountMasked && (
                  <div className="mt-4 pt-4 border-t border-border">
                    <div className="text-xs text-muted-foreground mb-2">
                      Bank details
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-medium text-foreground">
                        {transaction.senderBankName}
                      </span>
                      <span className="text-muted-foreground">••••</span>
                      <span className="font-mono text-foreground">
                        {transaction.senderAccountMasked}
                      </span>
                    </div>
                  </div>
                )}

              {/* Refund Info */}
              {transaction.refundedAmount > 0 && (
                <div className="mt-4 pt-4 border-t border-border">
                  <div className="text-xs text-muted-foreground mb-1">
                    Refunded amount
                  </div>
                  <div className="font-medium text-destructive text-sm tabular-nums">
                    {formatMoney(
                      transaction.currency,
                      transaction.refundedAmount,
                    )}
                  </div>
                </div>
              )}

              {/* Failure Info */}
              {transaction.status === "FAILED" && transaction.failureReason && (
                <div className="mt-4 pt-4 border-t border-border">
                  <div className="bg-destructive/8 border border-destructive/20 rounded-xl p-3.5">
                    <div className="text-sm font-semibold text-destructive mb-1">
                      Failure reason
                    </div>
                    <div className="text-sm text-destructive/85">
                      {transaction.failureReason}
                    </div>
                    {transaction.failureCode && (
                      <div className="text-xs text-destructive/70 mt-1 font-mono">
                        Code: {transaction.failureCode}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Risk Analysis - This is where the RiskIntelligenceDashboard would be injected */}
            {children}

            <div className="bg-card rounded-2xl border border-border p-6">
              <h3 className="font-display text-[15px] font-semibold text-foreground mb-4">
                Payment event timeline
              </h3>
              <PaymentEventTimeline transactionId={transaction.id} />
            </div>

            {/* Technical Details */}
            <div className="bg-surface rounded-2xl border border-border p-6">
              <h3 className="font-display text-[15px] font-semibold text-foreground mb-4">
                Technical details
              </h3>

              <div className="space-y-2.5 text-sm">
                {transaction.ipAddress && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">IP address</span>
                    <span className="font-mono text-foreground">
                      {transaction.ipAddress}
                    </span>
                  </div>
                )}

                {transaction.userAgent && (
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground shrink-0">
                      User agent
                    </span>
                    <span className="font-mono text-foreground text-xs max-w-md truncate">
                      {transaction.userAgent}
                    </span>
                  </div>
                )}

                <div className="flex justify-between">
                  <span className="text-muted-foreground">Environment</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      transaction.environment === "LIVE"
                        ? "bg-success/12 text-success"
                        : "bg-gold/20 text-gold-foreground"
                    }`}
                  >
                    {transaction.environment}
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="text-muted-foreground">Created at</span>
                  <span className="text-foreground">
                    {new Date(transaction.createdAt).toLocaleString()}
                  </span>
                </div>

                {transaction.processedAt && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Processed at</span>
                    <span className="text-foreground">
                      {new Date(transaction.processedAt).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="border-t border-border p-6 bg-surface flex items-center justify-between">
            <button
              onClick={onClose}
              className="px-5 py-2.5 border border-border-strong rounded-lg hover:bg-accent transition-colors font-medium text-sm text-foreground"
            >
              Close
            </button>

            <div className="flex gap-3">
              {transaction.status === "SUCCEEDED" && (
                <>
                  <button
                    onClick={() => setShowRefundModal(true)}
                    className="px-5 py-2.5 bg-gold text-gold-foreground rounded-lg hover:bg-gold/90 transition-colors font-semibold text-sm"
                  >
                    Issue refund
                  </button>

                  {showRefundModal && (
                    <CreateRefundModal
                      transaction={transaction}
                      onClose={() => setShowRefundModal(false)}
                      onSuccess={() => {
                        setShowRefundModal(false);
                        // refresh data if needed
                      }}
                    />
                  )}
                </>
              )}

              <a
                href={`/transactions/${transaction.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/92 transition-colors font-semibold text-sm"
              >
                Full details
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TransactionDetailModal;

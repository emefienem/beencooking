import { useEffect, useState } from "react";
import { X, ExternalLink, Copy, CheckCircle } from "lucide-react";
import { formatMoney } from "@/utils/helper";
import CreateRefundModal from "./CreateRefundModal";

const TransactionDetailModal = ({ transaction, onClose, children }: any) => {
  // console.log(transaction);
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
    SUCCEEDED: "bg-green-100 text-green-800",
    FAILED: "bg-red-100 text-red-800",
    PENDING: "bg-yellow-100 text-yellow-800",
    PROCESSING: "bg-blue-100 text-blue-800",
    CANCELLED: "bg-gray-100 text-gray-800",
    DISPUTED: "bg-orange-100 text-orange-800",
    REFUNDED: "bg-purple-100 text-purple-800",
    PARTIALLY_REFUNDED: "bg-purple-200 text-purple-700",
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black bg-opacity-50 transition-opacity"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative min-h-screen flex items-center justify-center p-4">
        <div
          className="relative bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-gray-200 bg-linear-to-r from-blue-50 to-indigo-50">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">
                Transaction Intelligence
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                {new Date(transaction.createdAt).toLocaleString()}
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white rounded-lg transition-colors"
            >
              <X className="w-6 h-6 text-gray-500" />
            </button>
          </div>

          {/* Content - Scrollable */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Transaction Overview */}
            <div className="bg-white rounded-xl border-2 border-gray-200 p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-4">Overview</h3>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <div className="text-sm text-gray-600 mb-1">
                    Transaction ID
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-medium">
                      {transaction.id}
                    </span>
                    <button
                      onClick={() => copyToClipboard(transaction.id)}
                      className="p-1 hover:bg-gray-100 rounded transition-colors"
                      title="Copy ID"
                    >
                      {copied ? (
                        <CheckCircle className="w-4 h-4 text-green-600" />
                      ) : (
                        <Copy className="w-4 h-4 text-gray-500" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-sm text-gray-600 mb-1">Amount</div>
                  <div className="text-2xl font-bold text-gray-900">
                    {formatMoney(transaction.currency, transaction.amount)}
                  </div>
                </div>

                <div>
                  <div className="text-sm text-gray-600 mb-1">Status</div>
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${
                      statusColors[transaction.status] ||
                      "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {transaction.status}
                  </span>
                </div>

                <div>
                  <div className="text-sm text-gray-600 mb-1">
                    Payment Method
                  </div>
                  <div className="font-medium text-gray-900">
                    {transaction.paymentMethod}
                  </div>
                </div>

                <div>
                  <div className="text-sm text-gray-600 mb-1">Fee</div>
                  <div className="font-medium text-gray-900">
                    {formatMoney(transaction.currency, transaction.fee)}
                  </div>
                </div>

                <div>
                  <div className="text-sm text-gray-600 mb-1">Net Amount</div>
                  <div className="font-medium text-gray-900">
                    {formatMoney(transaction.currency, transaction.netAmount)}
                  </div>
                </div>
              </div>

              {/* Payment Method Details */}
              {transaction.paymentMethod === "CARD" &&
                transaction.cardLast4 && (
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <div className="text-sm text-gray-600 mb-2">
                      Card Details
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-medium">
                        {transaction.cardBrand}
                      </span>
                      <span className="text-gray-500">••••</span>
                      <span className="font-mono">{transaction.cardLast4}</span>
                    </div>
                  </div>
                )}

              {transaction.paymentMethod === "BANK_TRANSFER" &&
                transaction.senderAccountMasked && (
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <div className="text-sm text-gray-600 mb-2">
                      Bank Details
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-medium">
                        {transaction.senderBankName}
                      </span>
                      <span className="text-gray-500">••••</span>
                      <span className="font-mono">
                        {transaction.senderAccountMasked}
                      </span>
                    </div>
                  </div>
                )}

              {/* Refund Info */}
              {transaction.refundedAmount > 0 && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <div className="text-sm text-gray-600 mb-1">
                    Refunded Amount
                  </div>
                  <div className="font-medium text-red-600">
                    {formatMoney(
                      transaction.currency,
                      transaction.refundedAmount,
                    )}
                  </div>
                </div>
              )}

              {/* Failure Info */}
              {transaction.status === "FAILED" && transaction.failureReason && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                    <div className="text-sm font-semibold text-red-900 mb-1">
                      Failure Reason
                    </div>
                    <div className="text-sm text-red-700">
                      {transaction.failureReason}
                    </div>
                    {transaction.failureCode && (
                      <div className="text-xs text-red-600 mt-1 font-mono">
                        Code: {transaction.failureCode}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Risk Analysis - This is where the RiskIntelligenceDashboard would be injected */}
            {children}

            {/* Technical Details */}
            <div className="bg-gray-50 rounded-xl border-2 border-gray-200 p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-4">
                Technical Details
              </h3>

              <div className="space-y-3 text-sm">
                {transaction.ipAddress && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">IP Address</span>
                    <span className="font-mono text-gray-900">
                      {transaction.ipAddress}
                    </span>
                  </div>
                )}

                {transaction.userAgent && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">User Agent</span>
                    <span className="font-mono text-gray-900 text-xs max-w-md truncate">
                      {transaction.userAgent}
                    </span>
                  </div>
                )}

                <div className="flex justify-between">
                  <span className="text-gray-600">Environment</span>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-medium ${
                      transaction.environment === "LIVE"
                        ? "bg-green-100 text-green-800"
                        : "bg-blue-100 text-blue-800"
                    }`}
                  >
                    {transaction.environment}
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="text-gray-600">Created At</span>
                  <span className="text-gray-900">
                    {new Date(transaction.createdAt).toLocaleString()}
                  </span>
                </div>

                {transaction.processedAt && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Processed At</span>
                    <span className="text-gray-900">
                      {new Date(transaction.processedAt).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="border-t border-gray-200 p-6 bg-gray-50 flex items-center justify-between">
            <button
              onClick={onClose}
              className="px-6 py-2 border-2 border-gray-300 rounded-lg hover:bg-white transition-colors font-medium text-gray-700"
            >
              Close
            </button>

            <div className="flex gap-3">
              {transaction.status === "SUCCEEDED" && (
                <>
                  <button
                    onClick={() => setShowRefundModal(true)}
                    className="px-6 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors font-medium"
                  >
                    Issue Refund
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
                className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
              >
                Full Details
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TransactionDetailModal;

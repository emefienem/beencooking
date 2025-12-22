import { useState } from "react";
import {
  X,
  AlertCircle,
  DollarSign,
  FileText,
  CheckCircle,
} from "lucide-react";
import api from "@/api/client";

const CreateRefundModal = ({ transaction, onClose, onSuccess }: any) => {
  const maxRefundable = transaction.amount - (transaction.refundedAmount || 0);
  const isFullyRefunded = maxRefundable <= 0;

  const [isPartialRefund, setIsPartialRefund] = useState(false);
  const [amount, setAmount] = useState<number>(maxRefundable);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const formatCurrency = (value: any) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: transaction.currency || "USD",
    }).format(value);

  const handleRefund = async () => {
    setError("");

    if (!reason.trim()) {
      setError("Please provide a refund reason.");
      return;
    }

    const refundAmount = isPartialRefund ? amount : maxRefundable;

    if (isPartialRefund) {
      if (!amount || refundAmount <= 0) {
        setError("Please enter a valid refund amount.");
        return;
      }
      if (refundAmount > maxRefundable) {
        setError(
          `Refund amount cannot exceed ${formatCurrency(maxRefundable)}.`
        );
        return;
      }
    }

    try {
      setLoading(true);
      const response = await api.createRefund({
        transactionId: transaction.id,
        amount: refundAmount,
        reason,
        notes: notes || undefined,
      });

      if (response.data.success) {
        setSuccess(true);
        setTimeout(() => {
          onSuccess && onSuccess(response.data);
          onClose();
        }, 2000);
      }
    } catch (error: any) {
      setError(error.error || "Failed to process refund.");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <Modal onClose={onClose}>
        <div className="text-center py-6">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-8 h-8 text-green-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Refund Processed!
          </h2>
          <p className="text-gray-600">
            The refund has been successfully processed and the funds will be
            returned.
          </p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose}>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          Process Refund
        </h2>
        <p className="text-gray-600">
          Issue a refund for transaction {transaction.id}
        </p>
      </div>

      <div className="bg-gray-50 rounded-lg p-4 mb-6">
        <div className="grid grid-cols-2 gap-4 mb-3">
          <div>
            <p className="text-sm text-gray-600">Original Amount</p>
            <p className="text-lg font-semibold text-gray-900">
              {formatCurrency(transaction.amount)}
            </p>
          </div>
          <div>
            <p className="text-sm text-gray-600">Already Refunded</p>
            <p className="text-lg font-semibold text-gray-900">
              {formatCurrency(transaction.refundedAmount || 0)}
            </p>
          </div>
        </div>
        <div className="pt-3 border-t border-gray-200">
          <p className="text-sm text-gray-600">Maximum Refundable</p>
          <p className="text-xl font-bold text-gray-900">
            {formatCurrency(maxRefundable)}
          </p>
        </div>
      </div>

      {isFullyRefunded ? (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6 flex gap-3">
          <AlertCircle className="w-5 h-5 text-yellow-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-yellow-800">
              Transaction Fully Refunded
            </p>
            <p className="text-sm text-yellow-700 mt-1">
              This transaction has already been fully refunded. No further
              refunds can be processed.
            </p>
          </div>
        </div>
      ) : (
        <>
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4 flex gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <p className="text-sm text-red-800">{error}</p>
            </div>
          )}

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Refund Type
            </label>
            <div className="space-y-3">
              <label className="flex items-start gap-3 p-4 border-2 border-gray-200 rounded-lg cursor-pointer hover:border-blue-500 transition-colors">
                <input
                  type="radio"
                  name="refundType"
                  checked={!isPartialRefund}
                  onChange={() => setIsPartialRefund(false)}
                  className="mt-1"
                />
                <div className="flex-1">
                  <div className="font-medium text-gray-900">Full Refund</div>
                  <div className="text-sm text-gray-600 mt-1">
                    Refund the entire remaining amount of{" "}
                    {formatCurrency(maxRefundable)}
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 border-2 border-gray-200 rounded-lg cursor-pointer hover:border-blue-500 transition-colors">
                <input
                  type="radio"
                  name="refundType"
                  checked={isPartialRefund}
                  onChange={() => setIsPartialRefund(true)}
                  className="mt-1"
                />
                <div className="flex-1">
                  <div className="font-medium text-gray-900">
                    Partial Refund
                  </div>
                  <div className="text-sm text-gray-600 mt-1">
                    Refund a specific amount less than the total
                  </div>
                </div>
              </label>
            </div>
          </div>

          {isPartialRefund && (
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Refund Amount
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <DollarSign className="w-5 h-5 text-gray-400" />
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={maxRefundable}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  placeholder="0.00"
                  className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <p className="text-sm text-gray-500 mt-1">
                Maximum: {formatCurrency(maxRefundable)}
              </p>
            </div>
          )}

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Refund Reason <span className="text-red-500">*</span>
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">Select a reason</option>
              <option value="Customer requested refund">
                Customer requested refund
              </option>
              <option value="Duplicate transaction">
                Duplicate transaction
              </option>
              <option value="Fraudulent transaction">
                Fraudulent transaction
              </option>
              <option value="Product not delivered">
                Product not delivered
              </option>
              <option value="Product defective">Product defective</option>
              <option value="Service not provided">Service not provided</option>
              <option value="Wrong amount charged">Wrong amount charged</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Additional Notes (Optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Add any additional details about this refund..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
            />
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleRefund}
              disabled={loading}
              className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
            >
              {loading ? "Processing..." : "Process Refund"}
            </button>
            <button
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </Modal>
  );
};

const Modal = ({ children, onClose }: any) => (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
    <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
      <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
            <FileText className="w-5 h-5 text-blue-600" />
          </div>
          <span className="text-lg font-semibold text-gray-900">
            Refund Transaction
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <X className="w-5 h-5 text-gray-500" />
        </button>
      </div>
      <div className="p-6">{children}</div>
    </div>
  </div>
);

export default CreateRefundModal;

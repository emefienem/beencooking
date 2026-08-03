import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import {
  Loader2,
  Upload,
  AlertTriangle,
  CheckCircle,
  XCircle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import api from "../../api/client";

type FormErrors = {
  transactionId?: string;
  amount?: string;
  reason?: string;
};

export default function ReportDisputePage() {
  const [searchParams] = useSearchParams();
  const txRef = searchParams.get("transactionId") ?? "";

  const [transactionId, setTransactionId] = useState(txRef);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});

  const createDispute = useMutation({
    mutationFn: () =>
      api.createDispute({
        transactionId: transactionId.trim(),
        amount: amount ? Number(amount) : undefined,
        reason: reason.trim(),
      }),
  });

  const validateForm = (): boolean => {
    const nextErrors: FormErrors = {};

    if (!transactionId.trim()) {
      nextErrors.transactionId = "Transaction reference is required.";
    }
    if (!reason.trim()) {
      nextErrors.reason = "Please provide a reason for this dispute.";
    }
    if (amount && Number(amount) <= 0) {
      nextErrors.amount = "Amount must be greater than 0.";
    }
    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validateForm()) {
      return;
    }

    createDispute.mutate();
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <Card className="max-w-lg w-full rounded-2xl">
        <CardContent className="p-6 space-y-5">
          {/* Header */}
          <div>
            <div className="flex items-center gap-2">
              <AlertTriangle className="text-yellow-600" />
              <h1 className="text-xl font-semibold">Report a Payment Issue</h1>
            </div>

            <p className="text-sm text-muted-foreground mt-2">
              If you believe there is an issue with a payment, please provide
              the transaction details below.
            </p>
          </div>

          {/* Transaction reference */}
          <div className="space-y-2">
            <label className="text-sm font-medium">
              Transaction Reference
              <span className="text-red-500 ml-1">*</span>
            </label>

            <Input
              value={transactionId}
              onChange={(e) => {
                setTransactionId(e.target.value);

                if (errors.transactionId) {
                  setErrors((prev) => ({
                    ...prev,
                    transactionId: undefined,
                  }));
                }
              }}
              placeholder="TXN_123456"
              aria-invalid={!!errors.transactionId}
              className={errors.transactionId ? "border-red-500" : ""}
              disabled={createDispute.isPending}
            />

            {errors.transactionId && (
              <p className="text-xs text-red-600">{errors.transactionId}</p>
            )}
          </div>

          {/* Amount */}
          <div className="space-y-2">
            <label className="text-sm font-medium">
              Amount <span className="text-muted-foreground">(optional)</span>
            </label>

            <Input
              type="number"
              min="0"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);

                if (errors.amount) {
                  setErrors((prev) => ({
                    ...prev,
                    amount: undefined,
                  }));
                }
              }}
              placeholder="5000"
              aria-invalid={!!errors.amount}
              className={errors.amount ? "border-red-500" : ""}
              disabled={createDispute.isPending}
            />

            {errors.amount && (
              <p className="text-xs text-red-600">{errors.amount}</p>
            )}
          </div>

          {/* Reason */}
          <div className="space-y-2">
            <label className="text-sm font-medium">
              Reason
              <span className="text-red-500 ml-1">*</span>
            </label>

            <Textarea
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (errors.reason) {
                  setErrors((prev) => ({
                    ...prev,
                    reason: undefined,
                  }));
                }
              }}
              placeholder="I don't recognize this payment / item not delivered"
              aria-invalid={!!errors.reason}
              className={errors.reason ? "border-red-500" : ""}
              disabled={createDispute.isPending}
              rows={4}
            />

            {errors.reason && (
              <p className="text-xs text-red-600">{errors.reason}</p>
            )}
          </div>

          {/* Evidence */}
          <div className="space-y-2">
            <label className="text-sm font-medium">
              Evidence <span className="text-muted-foreground">(optional)</span>
            </label>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={createDispute.isPending}
              onClick={() => document.getElementById("evidence")?.click()}
            >
              <Upload className="w-4 h-4 mr-2" />
              Upload file
            </Button>
            <input
              id="evidence"
              type="file"
              className="hidden"
              disabled={createDispute.isPending}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
              }}
            />
            {file && (
              <p className="text-xs text-muted-foreground">
                Selected: {file.name}
              </p>
            )}
          </div>

          {/* API error */}
          {createDispute.isError && (
            <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />

              <div>
                <p className="font-medium">Unable to submit dispute</p>
                <p className="mt-1">
                  {createDispute.error instanceof Error
                    ? createDispute.error.message
                    : "Something went wrong. Please try again."}
                </p>
              </div>
            </div>
          )}

          {/* Success */}
          {createDispute.isSuccess && (
            <div className="flex gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Dispute submitted successfully</p>
                <p className="mt-1">The merchant will review your dispute.</p>
              </div>
            </div>
          )}

          {/* Submit */}
          <Button
            className="w-full"
            disabled={createDispute.isPending || createDispute.isSuccess}
            onClick={handleSubmit}
          >
            {createDispute.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Submitting dispute...
              </>
            ) : createDispute.isSuccess ? (
              <>
                <CheckCircle className="w-4 h-4 mr-2" />
                Dispute submitted
              </>
            ) : (
              "Submit Dispute"
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

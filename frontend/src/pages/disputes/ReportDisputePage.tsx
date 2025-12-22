import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Upload, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import api from "../../api/client";

export default function ReportDisputePage() {
  const [searchParams] = useSearchParams();
  const txRef = searchParams.get("transactionId") ?? "";

  const [transactionId, setTransactionId] = useState(txRef);
  const [amount, setAmount] = useState<string>("");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const createDispute = useMutation({
    mutationFn: () =>
      api.createDispute({
        transactionId,
        amount: amount ? Number(amount) : undefined,
        reason,
      }),
  });

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <Card className="max-w-lg w-full rounded-2xl">
        <CardContent className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="text-yellow-600" />
            <h1 className="text-xl font-semibold">Report a Payment Issue</h1>
          </div>

          <p className="text-sm text-muted-foreground">
            If you believe there is an issue with a payment, please fill the
            form below. No account is required.
          </p>

          <div className="space-y-2">
            <label className="text-sm font-medium">Transaction Reference</label>
            <Input
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              placeholder="TXN_123456"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Amount (optional)</label>
            <Input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="5000"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Reason</label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="I don’t recognize this payment / item not delivered"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Evidence (optional)</label>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => document.getElementById("evidence")?.click()}
            >
              <Upload className="w-4 h-4 mr-2" /> Upload file
            </Button>
            <input
              id="evidence"
              type="file"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {file && <p className="text-xs">Selected: {file.name}</p>}
          </div>

          <Button
            className="w-full"
            disabled={createDispute.isPending}
            onClick={() => createDispute.mutate()}
          >
            {createDispute.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              "Submit Dispute"
            )}
          </Button>

          {createDispute.isSuccess && (
            <p className="text-green-600 text-sm text-center">
              Dispute submitted successfully. The merchant will review it.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

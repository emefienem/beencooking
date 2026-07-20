import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../../api/client";
import type { PaymentIntent } from "../../types/index.types";
import { useMerchant } from "@/context/AuthContext";
import { clearIdempotencyKey, getOrCreateIdempotencyKey } from "@/utils/helper";

type CreatePaymentData = {
  amount: number;
  currency: string;
  description?: string;
};

function CreatePaymentPage() {
  const merchant = useMerchant();
  const env = api.getEnvironment();
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [description, setDescription] = useState("");
  const [paymentLink, setPaymentLink] = useState("");
  const [merchantCurrencies, setMerchantCurrencies] = useState<string[]>([]);

  useEffect(() => {
    try {
      // Choose currency based on current environment
      const curr = merchant.currency;
      setCurrency(curr);
      setMerchantCurrencies([curr]); // could be multiple currencies if needed
    } catch (err: any) {
      console.error("Failed to fetch merchant", err);
    }
  }, [env]);
  const STORAGE_KEY = "create-payment-intent";
  const createMutation = useMutation<PaymentIntent, Error, CreatePaymentData>({
    mutationFn: async (data) => {
      const idempotencyKey = getOrCreateIdempotencyKey(STORAGE_KEY);

      const res = await api.createPaymentIntent(data, idempotencyKey);

      return res.data.data;
    },
    onSuccess: (result) => {
      clearIdempotencyKey(STORAGE_KEY);
      setPaymentLink(
        `${window.location.origin}/pay/${env}/${result.paymentIntentId}`,
      );
      toast.success("Payment link created!");
    },
    onError: (err: any) => {
      const message =
        err?.response?.data?.error ||
        err?.message ||
        "Failed to create payment link";
      toast.error(message);
      // toast.error(err.message || "Failed to create payment link"),
    },
  });

  const handleSubmit = () => {
    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    createMutation.mutate({
      amount: parseFloat(amount),
      currency,
      description,
    });
  };

  const copyLink = () => {
    navigator.clipboard.writeText(paymentLink);
    toast.success("Link copied!");
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-lg p-8 space-y-6">
        <h2 className="text-2xl font-bold text-gray-800 text-center">
          Create a Payment Link
        </h2>
        <p className="text-sm text-gray-500 text-center">
          Generate a secure payment link for your customers in seconds.
        </p>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Amount
            </label>
            <input
              type="number"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
          </div>

          {/* <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              <option value="NGN">NGN</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
            </select>
          </div> */}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              {merchantCurrencies.map((c, i) => (
                <option key={i} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description (optional)
            </label>
            <textarea
              placeholder="Payment for order #123"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:outline-none resize-none"
            />
          </div>
        </div>

        <button
          onClick={handleSubmit}
          disabled={createMutation.isPending}
          className={`w-full py-3 rounded-lg text-white font-semibold transition-colors cursor-pointer ${
            createMutation.isPending
              ? "bg-indigo-300 cursor-not-allowed"
              : "bg-indigo-600 hover:bg-indigo-700"
          }`}
        >
          {createMutation.isPending ? "Creating..." : "Create Payment Link"}
        </button>

        {paymentLink && (
          <div className="mt-6 bg-green-50 p-4 rounded-lg flex flex-col md:flex-row items-start md:items-center gap-4">
            <input
              type="text"
              value={paymentLink}
              readOnly
              className="flex-1 border border-green-200 rounded-lg px-4 py-2 focus:outline-none"
            />
            <button
              onClick={copyLink}
              className="bg-green-600 hover:bg-green-700 text-white rounded-lg px-4 py-2 font-medium transition-colors"
            >
              Copy Link
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default CreatePaymentPage;

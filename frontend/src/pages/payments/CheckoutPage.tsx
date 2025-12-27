import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { toast, Toaster } from "react-hot-toast";
import {
  CreditCard,
  Building2,
  Smartphone,
  Lock,
  CheckCircle,
  XCircle,
  Loader2,
  ArrowLeft,
} from "lucide-react";
import api from "../../api/client";
import { useParams } from "react-router-dom";
import type { PaymentIntent } from "@/types/index.types";
import {
  detectCardBrand,
  formatCardNumber,
  formatExpiryDate,
  formatMoney,
  validateCardNumber,
} from "@/utils/helper";
// import RiskInsight from "@/components/RiskInsight";
import CountdownTimer from "@/components/CountdownTimer";

function PaymentCheckout() {
  // const paymentIntentId =
  //   window.location.pathname.split("/pay/")[1] || "demo-payment-id";

  const { env, paymentIntentId } = useParams<{
    env: string;
    paymentIntentId: string;
  }>();

  const [paymentMethod, setPaymentMethod] = useState<
    "CARD" | "BANK_TRANSFER" | "WALLET"
  >("CARD");
  const [cardNumber, setCardNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [cvv, setCvv] = useState("");
  const [cardholderName, setCardholderName] = useState("");

  // Bank transfer
  const [bankAccount, setBankAccount] = useState("");
  const [accountName, setAccountName] = useState("");

  // Mobile money
  const [phoneNumber, setPhoneNumber] = useState("");
  const [provider, setProvider] = useState("M-PESA");

  const [paymentComplete, setPaymentComplete] = useState(false);
  const [paymentFailed, setPaymentFailed] = useState(false);
  const [paymentCancelled, setPaymentCancelled] = useState(false);

  const [envSet, setEnvSet] = useState(false);
  const [transactionId, setTransactionId] = useState<string | null>(null);

  useEffect(() => {
    if (env && (env === "test" || env === "live")) {
      api.setEnvironment(env);
      setEnvSet(true);
    }
  }, [env]);

  if (!paymentIntentId) {
    return <div>Invalid payment link</div>;
  }

  // fetch payment intent details
  const { data: intentWrapper, isLoading: loadingIntent } =
    useQuery<PaymentIntent>({
      queryKey: ["payment-intent", paymentIntentId, env],
      queryFn: () =>
        api.getPaymentIntent(paymentIntentId).then((res) => res.data.data),
      enabled: envSet && !!paymentIntentId,
    });
  const intent = intentWrapper;
  // console.log(intent);

  // confirm payment intent
  const confirmMutation = useMutation({
    mutationFn: async () => {
      return api.confirmPaymentIntent(paymentIntentId);
    },
    onSuccess: (res: any) => {
      const status = res.data.data?.status;

      if (status === "SUCCEEDED") {
        setPaymentComplete(true);
        toast.success("Payment successful!");
      } else if (status === "PROCESSING") {
        // Always trigger processPayment for processing intents
        processPaymentMutation.mutate(res.data.data);
      } else {
        toast.error("Payment could not be confirmed.");
        setPaymentFailed(true);
      }
    },
    onError: (error: any) => {
      const errMsg = error?.response?.data?.error;
      const errData = error?.response?.data?.data;

      if (errMsg === "Payment intent already succeeded") {
        setPaymentComplete(true);
        // Show dynamic status if available
        const status = errData?.status || "SUCCEEDED";
        toast.success(`Payment already ${status}`);
      } else {
        toast.error(errMsg || error.message || "Something went wrong");
      }
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => api.cancelPaymentIntent(paymentIntentId),
    onSuccess: () => {
      setPaymentCancelled(true);
      toast("Payment cancelled");
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || "Cannot cancel payment");
    },
  });

  // process payment
  const processPaymentMutation = useMutation({
    mutationFn: async (confirmedIntent?: any) => {
      // Use the latest intent passed from confirm
      const currentStatus = confirmedIntent?.status || intent?.status;

      if (currentStatus === "SUCCEEDED") {
        return { data: { status: "SUCCEEDED" } };
      }

      const paymentData: any = { paymentMethod };

      if (paymentMethod === "CARD") {
        paymentData.cardToken = `tok_${Math.random()
          .toString(36)
          .substring(7)}`;
        paymentData.cardLast4 = cardNumber.slice(-4);
        paymentData.cardBrand = detectCardBrand(cardNumber);
      } else if (paymentMethod === "BANK_TRANSFER") {
        paymentData.senderBankName = "Demo Bank";
        paymentData.senderAccountLast4 = bankAccount.slice(-4);
      } else if (paymentMethod === "WALLET") {
        paymentData.phoneNumber = phoneNumber;
        paymentData.provider = provider;
      }

      return api.processPayment(paymentIntentId, paymentData);
    },
    onSuccess: (result: any) => {
      const data = result.data.data;
      console.log(data);
      if (data.status === "SUCCEEDED") {
        setPaymentComplete(true);
        toast.success("Payment successful!");
        setTransactionId(data?.transactionId);
      } else if (data.status === "PROCESSING") {
        toast.loading(
          "Payment is still being processed. You will be notified when complete."
        );
        setPaymentComplete(true);
      } else {
        setPaymentFailed(true);
        toast.error("Payment failed");
        setTransactionId(data?.transactionId);
      }
    },
    onError: (error: any) => {
      if (error?.response?.data?.error === "Payment intent already succeeded") {
        setPaymentComplete(true);
        toast.success("Payment successful!");
      } else {
        setPaymentFailed(true);
        toast.error(error.message);
      }
    },
  });

  const handleCancel = () => {
    cancelMutation.mutate();
  };

  const handlePayment = () => {
    // Validate card
    if (paymentMethod === "CARD") {
      if (!cardNumber || !expiryDate || !cvv || !cardholderName) {
        toast.error("Please fill in all card details");
        return;
      }
      if (!validateCardNumber(cardNumber)) {
        toast.error("Invalid card number");
        return;
      }
    } else if (paymentMethod === "BANK_TRANSFER") {
      if (!bankAccount || !accountName) {
        toast.error("Please fill in all bank details");
        return;
      }
    } else if (paymentMethod === "WALLET") {
      if (!phoneNumber) {
        toast.error("Please enter your phone number");
        return;
      }
    }

    // Confirm the payment
    confirmMutation.mutate();
  };

  if (loadingIntent) {
    return (
      <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="flex items-center space-x-3">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
          <span className="text-lg text-gray-700">Loading payment...</span>
        </div>
      </div>
    );
  }

  if (!intent) {
    return (
      <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-2xl p-8 max-w-md text-center">
          <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Payment Not Found
          </h2>
          <p className="text-gray-600">
            This payment link is invalid or has expired.
          </p>
        </div>
      </div>
    );
  }

  // const riskScore = intent.riskScore.score;
  // const riskLevel = intent?.riskScore.level;

  if (paymentComplete) {
    return (
      <div className="min-h-screen bg-linear-to-br from-green-50 to-emerald-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-2xl p-8 max-w-md text-center">
          <div className="bg-green-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-12 h-12 text-green-600" />
          </div>
          <h2 className="text-3xl font-bold text-gray-900 mb-2">
            Payment Successful!
          </h2>
          <p className="text-gray-600 mb-6">
            Your payment of{" "}
            <span className="font-semibold">
              {formatMoney(Number(intent.amount), intent.currency)}
            </span>{" "}
            has been processed.
          </p>
          <div className="bg-gray-50 rounded-lg p-4 mb-6">
            <p className="text-sm text-gray-600">Payment ID</p>
            <p className="text-sm font-mono mt-1">{paymentIntentId}</p>
          </div>
          <button
            onClick={() => (window.location.href = "/")}
            className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 transition"
          >
            Done
          </button>
          <button
            onClick={() => {
              if (transactionId) {
                window.location.href = `/report-dispute?transactionId=${transactionId}`;
              } else {
                toast.error("Transaction not available yet.");
              }
            }}
            className="w-full mt-4 bg-yellow-600 text-white py-3 rounded-lg font-semibold hover:bg-yellow-700 transition"
          >
            Report a Dispute
          </button>
        </div>
      </div>
    );
  }

  if (paymentFailed) {
    return (
      <div className="min-h-screen bg-linear-to-br from-red-50 to-pink-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-2xl p-8 max-w-md text-center">
          <div className="bg-red-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
            <XCircle className="w-12 h-12 text-red-600" />
          </div>
          <h2 className="text-3xl font-bold text-gray-900 mb-2">
            Payment Failed
          </h2>
          <p className="text-gray-600 mb-6">
            Your payment could not be processed. Please try again or use a
            different payment method.
          </p>
          <button
            onClick={() => {
              setPaymentFailed(false);
              setPaymentComplete(false);
            }}
            className="w-full bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition"
          >
            Try Again
          </button>
          <button
            onClick={() => {
              if (transactionId) {
                window.location.href = `/report-dispute?transactionId=${transactionId}`;
              } else {
                toast.error("Transaction not available yet.");
              }
            }}
            className="w-full mt-4 bg-yellow-600 text-white py-3 rounded-lg font-semibold hover:bg-yellow-700 transition"
          >
            Report a Dispute
          </button>
        </div>
      </div>
    );
  }

  if (paymentCancelled) {
    return (
      <div className="min-h-screen bg-linear-to-br from-gray-50 to-gray-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-xl p-8 max-w-md text-center">
          <div className="bg-gray-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
            <XCircle className="w-12 h-12 text-gray-600" />
          </div>

          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Payment Cancelled
          </h2>

          <p className="text-gray-600 mb-6">
            Your payment of{" "}
            <span className="font-semibold">
              {formatMoney(Number(intent.amount), intent.currency)}
            </span>{" "}
            was cancelled and no charges were made.
          </p>

          <div className="bg-gray-50 rounded-lg p-4 mb-6">
            <p className="text-xs text-gray-500">Payment ID</p>
            <p className="text-sm font-mono mt-1 break-all">
              {paymentIntentId}
            </p>
          </div>

          <button
            onClick={() => (window.location.href = "/")}
            className="w-full bg-gray-900 text-white py-3 rounded-lg font-semibold hover:bg-gray-800 transition"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 py-8 px-4">
      <Toaster position="top-right" />

      <div className="max-w-4xl mx-auto">
        <button
          onClick={() => window.history.back()}
          className="flex items-center text-gray-700 hover:text-gray-900 mb-6"
        >
          <ArrowLeft className="w-5 h-5 mr-2" />
          Back
        </button>

        <div className="grid md:grid-cols-3 gap-6">
          {/* Payment Details */}
          <div className="md:col-span-1">
            <div className="bg-white rounded-xl shadow-lg p-6 sticky top-8">
              <h3 className="text-lg font-semibold mb-4">Order Summary</h3>

              {intent?.expiresAt && (
                <CountdownTimer
                  expiresAt={intent.expiresAt}
                  onExpire={() => {
                    toast.error("Payment link has expired");
                    setPaymentFailed(true);
                  }}
                />
              )}

              <div className="space-y-3 mb-6">
                <div className="flex justify-between">
                  <span className="text-gray-600">Merchant</span>
                  <span className="font-medium">
                    {intent?.merchant?.businessName}
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="text-gray-600">Amount</span>
                  <span className="font-semibold text-lg">
                    ${intent.amount} {intent.currency}
                  </span>
                </div>

                {intent.description && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Description</span>
                    <span className="text-sm">{intent.description}</span>
                  </div>
                )}

                {/* <div className="mb-6">
                  <RiskInsight
                    score={riskScore}
                    level={riskLevel}
                    recommendation={
                      riskLevel === "LOW"
                        ? "This payment appears safe."
                        : riskLevel === "MEDIUM"
                        ? "Proceed with caution."
                        : riskLevel === "HIGH"
                        ? "High risk detected. Payment may fail."
                        : riskLevel === "BLOCKED"
                        ? "This payment has been blocked for security reasons."
                        : undefined
                    }
                  />
                </div> */}
              </div>

              <div className="border-t pt-4">
                <div className="flex items-center text-green-600 text-sm">
                  <Lock className="w-4 h-4 mr-2" />
                  <span>Secured by PaymentFlow</span>
                </div>
              </div>
            </div>
          </div>

          {/* Payment Form */}
          <div className="md:col-span-2">
            <div className="bg-white rounded-xl shadow-lg p-8">
              <h2 className="text-2xl font-bold mb-6">Payment Method</h2>

              {/* Payment Method Tabs */}
              <div className="flex space-x-2 mb-8 border-b">
                <button
                  onClick={() => setPaymentMethod("CARD")}
                  className={`flex items-center space-x-2 px-4 py-3 border-b-2 transition ${
                    paymentMethod === "CARD"
                      ? "border-indigo-600 text-indigo-600"
                      : "border-transparent text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <CreditCard className="w-5 h-5" />
                  <span>Card</span>
                </button>

                <button
                  onClick={() => setPaymentMethod("BANK_TRANSFER")}
                  className={`flex items-center space-x-2 px-4 py-3 border-b-2 transition ${
                    paymentMethod === "BANK_TRANSFER"
                      ? "border-indigo-600 text-indigo-600"
                      : "border-transparent text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <Building2 className="w-5 h-5" />
                  <span>Bank</span>
                </button>

                <button
                  onClick={() => setPaymentMethod("WALLET")}
                  className={`flex items-center space-x-2 px-4 py-3 border-b-2 transition ${
                    paymentMethod === "WALLET"
                      ? "border-indigo-600 text-indigo-600"
                      : "border-transparent text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <Smartphone className="w-5 h-5" />
                  <span>Mobile Money</span>
                </button>
              </div>

              {/* Card Payment Form */}
              {paymentMethod === "CARD" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Cardholder Name
                    </label>
                    <input
                      type="text"
                      value={cardholderName}
                      onChange={(e) => setCardholderName(e.target.value)}
                      placeholder="John Doe"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Card Number
                    </label>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) =>
                        setCardNumber(formatCardNumber(e.target.value))
                      }
                      placeholder="1234 5678 9012 3456"
                      maxLength={19}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Expiry Date
                      </label>
                      <input
                        type="text"
                        value={expiryDate}
                        onChange={(e) =>
                          setExpiryDate(formatExpiryDate(e.target.value))
                        }
                        placeholder="MM/YY"
                        maxLength={5}
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        CVV
                      </label>
                      <input
                        type="text"
                        value={cvv}
                        onChange={(e) =>
                          setCvv(e.target.value.replace(/\D/g, "").slice(0, 3))
                        }
                        placeholder="123"
                        maxLength={3}
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Bank Transfer Form */}
              {paymentMethod === "BANK_TRANSFER" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Account Holder Name
                    </label>
                    <input
                      type="text"
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="John Doe"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Bank Account Number
                    </label>
                    <input
                      type="text"
                      value={bankAccount}
                      onChange={(e) => setBankAccount(e.target.value)}
                      placeholder="1234567890"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>

                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-800">
                    Bank transfers may take 1-2 business days to process.
                  </div>
                </div>
              )}

              {/* Mobile Money Form */}
              {paymentMethod === "WALLET" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Provider
                    </label>
                    <select
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    >
                      <option value="M-PESA">M-Pesa (Kenya)</option>
                      <option value="MTN">MTN Mobile Money</option>
                      <option value="AIRTEL">Airtel Money</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="+254712345678"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>

                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-800">
                    You will receive a prompt on your phone to authorize the
                    payment.
                  </div>
                </div>
              )}

              {/* Pay Button */}
              <button
                onClick={handlePayment}
                disabled={
                  confirmMutation.isPending || processPaymentMutation.isPending
                }
                className="w-full mt-8 bg-indigo-600 text-white py-4 rounded-lg font-semibold text-lg hover:bg-indigo-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
              >
                {confirmMutation.isPending ||
                processPaymentMutation.isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  `Pay $${intent.amount} ${intent.currency}`
                )}
              </button>

              <p className="text-center text-sm text-gray-600 mt-4">
                By completing this payment, you agree to our Terms of Service
              </p>
              <button
                onClick={handleCancel}
                className="text-gray-500 underline"
              >
                Cancel payment
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PaymentCheckout;

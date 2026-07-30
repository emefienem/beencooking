import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
  TestTube,
  AlertCircle,
  ShieldCheck,
} from "lucide-react";
import api from "../../api/client";
import { useParams } from "react-router-dom";
import type {
  Environment,
  PaymentFailureCode,
  PaymentIntent,
} from "@/types/index.types";
import {
  clearIdempotencyKey,
  detectCardBrand,
  formatCardNumber,
  formatExpiryDate,
  formatMoney,
  getOrCreateIdempotencyKey,
  validateCardNumber,
} from "@/utils/helper";
import CountdownTimer from "@/components/CountdownTimer";

function PaymentCheckout() {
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

  // Test mode simulation controls
  const [showSimulation, setShowSimulation] = useState(false);
  const [simulationOutcome, setSimulationOutcome] = useState<
    "success" | "fail" | undefined
  >(undefined);
  const [simulationFailureCode, setSimulationFailureCode] = useState<
    PaymentFailureCode | undefined
  >(undefined);

  const [paymentComplete, setPaymentComplete] = useState(false);
  const [paymentFailed, setPaymentFailed] = useState(false);
  const [paymentCancelled, setPaymentCancelled] = useState(false);

  const [envSet, setEnvSet] = useState(false);
  const [transactionId, setTransactionId] = useState<string | null>(null);

  const [failureReason, setFailureReason] = useState<string | null>(null);
  const [failureCode, setFailureCode] = useState<string | null>(null);
  const [hasProcessed, setHasProcessed] = useState(false);

  const queryClient = useQueryClient();
  useEffect(() => {
    if (env && (env === "test" || env === "live")) {
      api.setEnvironmentDirect(env as Environment);
      setEnvSet(true);
      setShowSimulation(env === "test");
    }
  }, [env]);

  if (!paymentIntentId) {
    return <div>Invalid payment link</div>;
  }

  // fetch payment intent details with polling for stuck payments
  const { data: intent, isLoading: loadingIntent } = useQuery<PaymentIntent>({
    queryKey: ["payment-intent", paymentIntentId, env],
    queryFn: () =>
      api.getPaymentIntent(paymentIntentId).then((res) => res.data.data),
    enabled: envSet && !!paymentIntentId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "PROCESSING" ? 10000 : false;
    },
  });

  // Confirm payment intent
  const confirmMutation = useMutation({
    mutationFn: () => api.confirmPaymentIntent(paymentIntentId),

    onSuccess: async (res: any) => {
      const status = res.data.data?.status;

      // Refresh cached payment intent
      await queryClient.invalidateQueries({
        queryKey: ["payment-intent", paymentIntentId, env],
      });

      if (status === "SUCCEEDED") {
        setPaymentComplete(true);
        toast.success("Payment successful!");
        return;
      }

      if (status === "PROCESSING") {
        if (!hasProcessed) {
          setHasProcessed(true);
          processPaymentMutation.mutate(res.data.data);
        }
        return;
      }

      setPaymentFailed(true);
      toast.error("Payment could not be confirmed.");
    },

    onError: (error: any) => {
      const errMsg = error?.response?.data?.error;
      const errData = error?.response?.data?.data;

      if (errMsg === "Payment intent already succeeded") {
        setPaymentComplete(true);
        toast.success(`Payment already ${errData?.status || "SUCCEEDED"}`);
        return;
      }

      setPaymentFailed(true);
      toast.error(errMsg || "Unable to confirm payment");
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

  // Process payment with simulation support
  const storageKey = `process-payment:${paymentIntentId}`;
  const processPaymentMutation = useMutation({
    mutationFn: async (confirmedIntent?: any) => {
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

      // Add simulation parameters if in test mode
      if (env === "test" && (simulationOutcome || simulationFailureCode)) {
        paymentData.simulation = {
          outcome: simulationOutcome,
          failureCode: simulationFailureCode,
        };
      }

      // Add idempotency key
      const idempotencyKey = getOrCreateIdempotencyKey(storageKey);

      return api.processPayment(paymentIntentId, paymentData, idempotencyKey);
    },
    onSuccess: (result: any) => {
      const data = result.data.data;
      queryClient.invalidateQueries({
        queryKey: ["payment-intent", paymentIntentId, env],
      });
      if (data.status === "SUCCEEDED") {
        setSimulationOutcome(undefined);
        setSimulationFailureCode(undefined);
        setPaymentComplete(true);
        toast.success("Payment successful!");
        setTransactionId(data?.transactionId);
        clearIdempotencyKey(storageKey);
      } else if (data.status === "PROCESSING") {
        toast.loading("Payment is being processed. This may take a moment...", {
          duration: 10000,
        });
      } else {
        setFailureReason(data.failureReason);
        setFailureCode(data.failureCode);
        setPaymentFailed(true);
        toast.error("Payment failed");
        setTransactionId(data?.transactionId);
      }
    },
    onError: (error: any) => {
      const errorResponse = error?.response?.data;

      if (errorResponse?.error === "Payment intent already succeeded") {
        setPaymentComplete(true);
        toast.success("Payment successful!");
      } else if (errorResponse?.error === "Idempotency key conflict") {
        toast.error("This payment is already being processed. Please wait.");
      } else if (
        errorResponse?.error === "Payment is already being processed"
      ) {
        toast.error("Payment is already in progress. Please wait.");
      } else {
        setFailureReason(
          errorResponse?.error || "Payment could not be processed.",
        );

        setFailureCode(errorResponse?.data?.failureCode || null);

        setPaymentFailed(true);

        toast.error(errorResponse?.error || "Payment failed");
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

    confirmMutation.mutate();
  };

  if (loadingIntent) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-secondary" />
          <span className="text-[15px] text-muted-foreground">
            Loading payment…
          </span>
        </div>
      </div>
    );
  }

  if (!intent) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="bg-card border border-border rounded-2xl shadow-sm p-8 max-w-md text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-destructive/10">
            <XCircle className="w-7 h-7 text-destructive" />
          </div>
          <h2 className="font-display text-xl font-bold text-foreground mb-2">
            Payment not found
          </h2>
          <p className="text-muted-foreground text-sm">
            This payment link is invalid or has expired.
          </p>
        </div>
      </div>
    );
  }

  if (paymentComplete) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="bg-card border border-border rounded-2xl shadow-sm p-8 max-w-md w-full text-center">
          <div className="bg-success/12 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-8 h-8 text-success" />
          </div>
          <h2 className="font-display text-2xl font-bold text-foreground mb-2">
            Payment successful
          </h2>
          <p className="text-muted-foreground mb-6 text-sm">
            Your payment of{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {formatMoney(intent.currency, Number(intent.amount))}
            </span>{" "}
            has been processed.
          </p>
          <div className="bg-surface rounded-xl border border-border p-4 mb-6">
            <p className="text-xs text-muted-foreground">Payment ID</p>
            <p className="text-sm font-mono mt-1 text-foreground break-all">
              {paymentIntentId}
            </p>
          </div>
          <button
            onClick={() => (window.location.href = "/")}
            className="w-full bg-primary text-primary-foreground py-3 rounded-xl font-semibold hover:bg-primary/92 transition"
          >
            Done
          </button>
          {transactionId && (
            <button
              onClick={() => {
                window.location.href = `/report-dispute?transactionId=${transactionId}`;
              }}
              className="w-full mt-3 border border-border text-foreground py-3 rounded-xl font-semibold hover:bg-accent transition"
            >
              Report a dispute
            </button>
          )}
        </div>
      </div>
    );
  }

  const retryAllowed = !["fraud_suspected", "risk_blocked"].includes(
    failureCode ?? "",
  );

  if (paymentFailed) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="bg-card border border-border rounded-2xl shadow-sm p-8 max-w-md w-full text-center">
          <div className="bg-destructive/12 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6">
            <XCircle className="w-8 h-8 text-destructive" />
          </div>
          <h2 className="font-display text-2xl font-bold text-foreground mb-2">
            Payment failed
          </h2>
          <p className="text-muted-foreground mb-6 text-sm">
            {failureReason || "Your payment could not be processed."}
          </p>
          {failureCode && (
            <p className="text-xs text-muted-foreground mb-6">
              Error code:{" "}
              <span className="font-mono bg-surface border border-border px-2 py-1 rounded-md">
                {failureCode}
              </span>
            </p>
          )}
          {retryAllowed && (
            <button
              onClick={() => {
                setPaymentFailed(false);
                setPaymentComplete(false);
                setFailureReason(null);
                setFailureCode(null);
                setSimulationOutcome(undefined);
                setSimulationFailureCode(undefined);
              }}
              className="w-full bg-primary text-primary-foreground py-3 rounded-xl font-semibold hover:bg-primary/92 transition"
            >
              Try again
            </button>
          )}
          {!retryAllowed && (
            <div className="mb-4 p-4 bg-warning/15 border border-warning/30 rounded-xl">
              <p className="text-sm text-warning-foreground">
                This payment can't be retried. Please contact support for
                assistance.
              </p>
            </div>
          )}
          {transactionId && (
            <button
              onClick={() => {
                window.location.href = `/report-dispute?transactionId=${transactionId}`;
              }}
              className="w-full mt-3 border border-border text-foreground py-3 rounded-xl font-semibold hover:bg-accent transition"
            >
              Report a dispute
            </button>
          )}
        </div>
      </div>
    );
  }

  if (paymentCancelled) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="bg-card border border-border rounded-2xl shadow-sm p-8 max-w-md w-full text-center">
          <div className="bg-muted w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6">
            <XCircle className="w-8 h-8 text-muted-foreground" />
          </div>
          <h2 className="font-display text-xl font-bold text-foreground mb-2">
            Payment cancelled
          </h2>
          <p className="text-muted-foreground mb-6 text-sm">
            Your payment of{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {formatMoney(intent.currency, Number(intent.amount))}
            </span>{" "}
            was cancelled and no charges were made.
          </p>
          <div className="bg-surface rounded-xl border border-border p-4 mb-6">
            <p className="text-xs text-muted-foreground">Payment ID</p>
            <p className="text-sm font-mono mt-1 text-foreground break-all">
              {paymentIntentId}
            </p>
          </div>
          <button
            onClick={() => (window.location.href = "/")}
            className="w-full bg-primary text-primary-foreground py-3 rounded-xl font-semibold hover:bg-primary/92 transition"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  const isRecurring = intent.paymentType === "RECURRING";
  const subscription = intent.subscription;
  const plan = subscription?.plan;

  return (
    <div className="min-h-screen bg-background py-8 px-4">
      <Toaster position="top-right" />

      <div className="max-w-4xl mx-auto">
        <button
          onClick={() => window.history.back()}
          className="flex items-center text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back
        </button>

        <div className="grid md:grid-cols-5 gap-6">
          {/* Payment Details */}
          <div className="md:col-span-2">
            <div className="bg-card border border-border rounded-2xl p-6 sticky top-8 shadow-sm">
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-display text-lg font-semibold text-foreground">
                  {isRecurring ? "Subscription summary" : "Order summary"}
                </h3>

                {isRecurring && (
                  <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-primary/10 text-primary">
                    Recurring
                  </span>
                )}
              </div>

              {isRecurring && plan ? (
                <>
                  <div className="mb-6">
                    <h4 className="font-display text-xl font-bold text-foreground">
                      {plan.name}
                    </h4>

                    {plan.description && (
                      <p className="text-sm text-muted-foreground mt-1">
                        {plan.description}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-border bg-surface p-4 mb-5">
                    <div className="flex items-end justify-between">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {plan.trialPeriodDays
                            ? `${plan.trialPeriodDays}-day trial`
                            : "Subscription"}
                        </p>

                        <p className="font-display text-2xl font-bold text-foreground mt-1 tabular-nums">
                          {formatMoney(plan.currency, plan.amount)}
                        </p>
                      </div>

                      <span className="text-sm text-muted-foreground mb-1">
                        / {plan.interval.toLowerCase()}
                      </span>
                    </div>
                  </div>

                  {plan.features?.length > 0 && (
                    <div className="mb-6">
                      <p className="text-sm font-semibold text-foreground mb-3">
                        What's included
                      </p>

                      <div className="space-y-2.5">
                        {plan.features.map((feature) => (
                          <div
                            key={feature}
                            className="flex items-start gap-2 text-sm text-muted-foreground"
                          >
                            <CheckCircle className="w-4 h-4 text-success shrink-0 mt-0.5" />
                            <span>{feature}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="border-t border-border pt-4 space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">
                        {plan.trialPeriodDays ? "Due today" : "Today"}
                      </span>

                      <span className="font-semibold text-foreground">
                        {plan.trialPeriodDays
                          ? plan.setupFee
                            ? formatMoney(plan.currency, plan.setupFee)
                            : "€0"
                          : formatMoney(plan.currency, plan.amount)}
                      </span>
                    </div>

                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Recurring</span>

                      <span className="font-medium text-foreground">
                        {formatMoney(plan.currency, plan.amount)}
                        {" / "}
                        {plan.interval.toLowerCase()}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-3 mb-6">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Merchant</span>
                      <span className="font-medium text-foreground">
                        {intent.merchant?.businessName}
                      </span>
                    </div>

                    <div className="flex justify-between items-baseline pt-3 border-t border-border">
                      <span className="text-muted-foreground text-sm">
                        Amount
                      </span>

                      <span className="font-display font-bold text-xl text-foreground tabular-nums">
                        {intent.amount} {intent.currency}
                      </span>
                    </div>

                    {intent.description && (
                      <div className="flex justify-between text-sm pt-1">
                        <span className="text-muted-foreground">
                          Description
                        </span>

                        <span className="text-foreground text-right">
                          {intent.description}
                        </span>
                      </div>
                    )}
                  </div>
                </>
              )}
              {intent.expiresAt && (
                <div className="mb-5">
                  <CountdownTimer expiresAt={intent.expiresAt} />
                </div>
              )}

              <div className="border-t border-border pt-4">
                <div className="flex items-center text-success text-xs font-medium">
                  <Lock className="w-3.5 h-3.5 mr-1.5" />
                  <span>Secured by EBINUM</span>
                </div>
              </div>
            </div>
          </div>

          {/* Payment Form */}
          <div className="md:col-span-3">
            <div className="bg-card border border-border rounded-2xl shadow-sm p-6 sm:p-8">
              {/* Test Mode Banner */}
              {showSimulation && (
                <div className="mb-6 bg-gold/10 border border-gold/30 rounded-xl p-4">
                  <div className="flex items-center mb-3">
                    <TestTube className="w-4.5 h-4.5 text-gold-foreground mr-2" />
                    <span className="font-semibold text-sm text-gold-foreground">
                      Test mode simulation
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">
                        Simulate outcome
                      </label>
                      <select
                        value={simulationOutcome || ""}
                        onChange={(e) =>
                          setSimulationOutcome(
                            e.target.value as "success" | "fail" | undefined,
                          )
                        }
                        disabled={
                          confirmMutation.isPending ||
                          processPaymentMutation.isPending
                        }
                        className="w-full px-3.5 py-2.5 border border-input rounded-lg bg-surface-elevated text-sm text-foreground focus:ring-2 focus:ring-ring focus:outline-none"
                      >
                        <option value="">Random (default)</option>
                        <option value="success">Force success</option>
                        <option value="fail">Force failure</option>
                      </select>
                    </div>

                    {simulationOutcome === "fail" && (
                      <div>
                        <label className="block text-sm font-medium text-foreground mb-1.5">
                          Failure type
                        </label>
                        <select
                          value={simulationFailureCode || ""}
                          onChange={(e) =>
                            setSimulationFailureCode(
                              e.target.value as PaymentFailureCode,
                            )
                          }
                          className="w-full px-3.5 py-2.5 border border-input rounded-lg bg-surface-elevated text-sm text-foreground focus:ring-2 focus:ring-ring focus:outline-none"
                        >
                          <option value="">Random failure</option>
                          <option value="insufficient_funds">
                            Insufficient funds
                          </option>
                          <option value="card_declined">Card declined</option>
                          <option value="invalid_card">Invalid card</option>
                          <option value="expired_card">Expired card</option>
                          <option value="fraud_suspected">
                            Fraud suspected
                          </option>
                          <option value="risk_blocked">Risk blocked</option>
                          <option value="gateway_error">Gateway error</option>
                          <option value="network_error">Network error</option>
                        </select>
                      </div>
                    )}

                    <div className="flex items-start text-xs text-gold-foreground/80 mt-2">
                      <AlertCircle className="w-3.5 h-3.5 mr-1.5 shrink-0 mt-0.5" />
                      <span>
                        This is a test payment. No real money will be charged —
                        use these controls to try success and failure scenarios.
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Processing State Banner */}
              {intent?.status === "PROCESSING" && (
                <div className="mb-6 bg-secondary/8 border border-secondary/25 rounded-xl p-4">
                  <div className="flex items-center">
                    <Loader2 className="w-4.5 h-4.5 text-secondary mr-2 animate-spin" />
                    <span className="font-medium text-sm text-foreground">
                      Payment processing
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1.5">
                    Your payment is being processed. This may take a moment…
                  </p>
                </div>
              )}

              <h2 className="font-display text-xl font-bold text-foreground mb-6">
                Payment method
              </h2>

              {/* Payment Method Tabs */}
              <div className="flex gap-1 mb-8 border-b border-border">
                <button
                  onClick={() => setPaymentMethod("CARD")}
                  className={`flex items-center gap-2 px-4 py-3 border-b-2 text-sm font-medium transition ${
                    paymentMethod === "CARD"
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Card</span>
                </button>

                <button
                  onClick={() => setPaymentMethod("BANK_TRANSFER")}
                  className={`flex items-center gap-2 px-4 py-3 border-b-2 text-sm font-medium transition ${
                    paymentMethod === "BANK_TRANSFER"
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  <span>Bank</span>
                </button>

                <button
                  onClick={() => setPaymentMethod("WALLET")}
                  className={`flex items-center gap-2 px-4 py-3 border-b-2 text-sm font-medium transition ${
                    paymentMethod === "WALLET"
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Mobile money</span>
                </button>
              </div>

              {/* Card Payment Form */}
              {paymentMethod === "CARD" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Cardholder name
                    </label>
                    <input
                      type="text"
                      value={cardholderName}
                      onChange={(e) => setCardholderName(e.target.value)}
                      placeholder="John Doe"
                      className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Card number
                    </label>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) =>
                        setCardNumber(formatCardNumber(e.target.value))
                      }
                      placeholder="1234 5678 9012 3456"
                      maxLength={19}
                      className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">
                        Expiry date
                      </label>
                      <input
                        type="text"
                        value={expiryDate}
                        onChange={(e) =>
                          setExpiryDate(formatExpiryDate(e.target.value))
                        }
                        placeholder="MM/YY"
                        maxLength={5}
                        className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">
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
                        className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Bank Transfer Form */}
              {paymentMethod === "BANK_TRANSFER" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Account holder name
                    </label>
                    <input
                      type="text"
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="John Doe"
                      className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Bank account number
                    </label>
                    <input
                      type="text"
                      value={bankAccount}
                      onChange={(e) => setBankAccount(e.target.value)}
                      placeholder="1234567890"
                      className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
                    />
                  </div>

                  <div className="bg-secondary/8 border border-secondary/20 rounded-lg p-4 text-sm text-foreground/80">
                    Bank transfers may take 1–2 business days to process.
                  </div>
                </div>
              )}

              {/* Mobile Money Form */}
              {paymentMethod === "WALLET" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Provider
                    </label>
                    <select
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
                    >
                      <option value="M-PESA">M-Pesa (Kenya)</option>
                      <option value="MTN">MTN Mobile Money</option>
                      <option value="AIRTEL">Airtel Money</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Phone number
                    </label>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="+254712345678"
                      className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
                    />
                  </div>

                  <div className="bg-secondary/8 border border-secondary/20 rounded-lg p-4 text-sm text-foreground/80">
                    You'll receive a prompt on your phone to authorize the
                    payment.
                  </div>
                </div>
              )}

              {/* Pay Button */}
              <button
                onClick={handlePayment}
                disabled={
                  confirmMutation.isPending ||
                  processPaymentMutation.isPending ||
                  intent?.status === "PROCESSING"
                }
                className="w-full mt-8 bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-[15px] hover:bg-primary/92 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
              >
                {confirmMutation.isPending ||
                processPaymentMutation.isPending ? (
                  <>
                    <Loader2 className="w-4.5 h-4.5 mr-2 animate-spin" />
                    Processing…
                  </>
                ) : intent?.status === "PROCESSING" ? (
                  "Payment in progress…"
                ) : (
                  `Pay ${intent.amount} ${intent.currency}`
                )}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground mt-4">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  By completing this payment, you agree to our Terms of Service
                </span>
              </div>
              <button
                onClick={handleCancel}
                disabled={
                  confirmMutation.isPending || processPaymentMutation.isPending
                }
                className="w-full text-center text-muted-foreground text-sm underline mt-3 disabled:opacity-50 hover:text-foreground transition-colors"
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

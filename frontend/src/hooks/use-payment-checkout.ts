import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { useStripe, useElements, CardElement } from "@stripe/react-stripe-js";
import type {
  Environment,
  PaymentFailureCode,
  PaymentIntent,
} from "@/types/index.types";
import {
  clearIdempotencyKey,
  detectCardBrand,
  getOrCreateIdempotencyKey,
  validateCardNumber,
} from "@/utils/helper";
import api from "@/api/client";

export type PaymentMethodType = "CARD" | "BANK_TRANSFER" | "WALLET";

interface UsePaymentCheckoutArgs {
  paymentIntentId: string | undefined;
  env: string | undefined;
}

export function usePaymentCheckout({
  paymentIntentId,
  env,
}: UsePaymentCheckoutArgs) {
  const queryClient = useQueryClient();
  const isLive = env?.toLowerCase() === "live";

  // Only defined when this hook is rendered inside <StripeProvider>/<Elements>,
  // which PaymentCheckout only mounts for env === "live".
  const stripe = useStripe();
  const elements = useElements();

  const [envSet, setEnvSet] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>("CARD");
  const [cardNumber, setCardNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [cvv, setCvv] = useState("");
  const [cardholderName, setCardholderName] = useState("");
  const [bankAccount, setBankAccount] = useState("");
  const [accountName, setAccountName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [provider, setProvider] = useState("M-PESA");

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
  const [transactionId, setTransactionId] = useState<string | null>(null);
  const [failureReason, setFailureReason] = useState<string | null>(null);
  const [failureCode, setFailureCode] = useState<string | null>(null);
  const [hasProcessed, setHasProcessed] = useState(false);
  const [isCreatingPaymentMethod, setIsCreatingPaymentMethod] = useState(false);

  // Ref, not state: the payment method id needs to be readable synchronously
  // by processPaymentMutation's mutationFn the moment confirmMutation
  // succeeds, without waiting on a re-render to land first.
  const stripePaymentMethodIdRef = useRef<string | null>(null);

  const availablePaymentMethods: PaymentMethodType[] = isLive
    ? ["CARD"]
    : ["CARD", "BANK_TRANSFER", "WALLET"];

  useEffect(() => {
    if (isLive && paymentMethod !== "CARD") {
      setPaymentMethod("CARD");
    }
  }, [isLive, paymentMethod]);

  useEffect(() => {
    if (env && (env === "test" || env === "live")) {
      api.setEnvironmentDirect(env as Environment);
      setEnvSet(true);
      setShowSimulation(env === "test");
    }
  }, [env]);

  const { data: intent, isLoading: loadingIntent } = useQuery<PaymentIntent>({
    queryKey: ["payment-intent", paymentIntentId, env],
    queryFn: () =>
      api
        .getPaymentIntent(paymentIntentId as string)
        .then((res) => res.data.data),
    enabled: envSet && !!paymentIntentId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "PROCESSING" ? 10000 : false;
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => api.confirmPaymentIntent(paymentIntentId as string),
    onSuccess: async (res: any) => {
      const status = res.data.data?.status;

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
    mutationFn: () => api.cancelPaymentIntent(paymentIntentId as string),
    onSuccess: () => {
      setPaymentCancelled(true);
      toast("Payment cancelled");
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || "Cannot cancel payment");
    },
  });

  const storageKey = `process-payment:${paymentIntentId}`;

  const processPaymentMutation = useMutation({
    mutationFn: async (confirmedIntent?: any) => {
      const currentStatus = confirmedIntent?.status || intent?.status;

      if (currentStatus === "SUCCEEDED") {
        return { data: { status: "SUCCEEDED" } };
      }

      const paymentData: any = { paymentMethod };

      if (isLive) {
        if (paymentMethod !== "CARD") {
          throw new Error(
            "Only card payments are supported for live transactions.",
          );
        }
        if (!stripePaymentMethodIdRef.current) {
          throw new Error("Card details weren't confirmed. Please try again.");
        }
        paymentData.stripePaymentMethodId = stripePaymentMethodIdRef.current;
      } else if (paymentMethod === "CARD") {
        paymentData.cardToken = `tok_${Math.random().toString(36).substring(7)}`;
        paymentData.cardLast4 = cardNumber.slice(-4);
        paymentData.cardBrand = detectCardBrand(cardNumber);
      } else if (paymentMethod === "BANK_TRANSFER") {
        paymentData.senderBankName = "Demo Bank";
        paymentData.senderAccountLast4 = bankAccount.slice(-4);
      } else if (paymentMethod === "WALLET") {
        paymentData.phoneNumber = phoneNumber;
        paymentData.provider = provider;
      }

      if (env === "test" && (simulationOutcome || simulationFailureCode)) {
        paymentData.simulation = {
          outcome: simulationOutcome,
          failureCode: simulationFailureCode,
        };
      }

      const idempotencyKey = getOrCreateIdempotencyKey(storageKey);

      return api.processPayment(
        paymentIntentId as string,
        paymentData,
        idempotencyKey,
      );
    },
    onSuccess: async (result: any) => {
      const data = result.data.data;
      if (data.status === "requires_action") {
        if (!stripe) {
          setFailureReason(
            "Payment form isn't ready. Please refresh and try again.",
          );
          setPaymentFailed(true);
          return;
        }

        const { error, paymentIntent: confirmedPI } =
          await stripe.confirmCardPayment(data.clientSecret);

        if (error) {
          setFailureReason(error.message || "Card authentication failed.");
          setPaymentFailed(true);
          toast.error(error.message || "Card authentication failed");
          return;
        }

        if (confirmedPI?.status === "succeeded") {
          toast.loading("Confirming payment…", { duration: 8000 });
          await queryClient.invalidateQueries({
            queryKey: ["payment-intent", paymentIntentId, env],
          });
          return;
        }

        setFailureReason("Card authentication was not completed.");
        setPaymentFailed(true);
        return;
      }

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
          errorResponse?.error ||
            error?.message ||
            "Payment could not be processed.",
        );
        setFailureCode(errorResponse?.data?.failureCode || null);
        setPaymentFailed(true);
        toast.error(errorResponse?.error || error?.message || "Payment failed");
      }
    },
  });

  const handleCancel = () => cancelMutation.mutate();

  const handlePayment = async () => {
    if (isLive) {
      if (paymentMethod !== "CARD") {
        toast.error(
          "Only card payments are currently supported for live transactions",
        );
        return;
      }
      if (!stripe || !elements) {
        toast.error("Payment form is still loading. Please wait a moment.");
        return;
      }
      if (!cardholderName.trim()) {
        toast.error("Enter the name on the card");
        return;
      }

      const cardElement = elements.getElement(CardElement);
      if (!cardElement) {
        toast.error("Card details are missing");
        return;
      }

      setIsCreatingPaymentMethod(true);
      const { error, paymentMethod: pm } = await stripe.createPaymentMethod({
        type: "card",
        card: cardElement,
        billing_details: { name: cardholderName },
      });
      setIsCreatingPaymentMethod(false);

      if (error) {
        toast.error(error.message || "Couldn't validate your card");
        return;
      }

      stripePaymentMethodIdRef.current = pm.id;
      confirmMutation.mutate();
      return;
    }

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

  const resetForRetry = () => {
    setPaymentFailed(false);
    setPaymentComplete(false);
    setFailureReason(null);
    setFailureCode(null);
    setSimulationOutcome(undefined);
    setSimulationFailureCode(undefined);
    stripePaymentMethodIdRef.current = null;
    setHasProcessed(false);
  };

  const retryAllowed = !["fraud_suspected", "risk_blocked"].includes(
    failureCode ?? "",
  );

  const isProcessing =
    confirmMutation.isPending ||
    processPaymentMutation.isPending ||
    isCreatingPaymentMethod;

  return {
    intent,
    loadingIntent,

    // environment
    isLive,
    availablePaymentMethods,

    paymentMethod,
    setPaymentMethod,
    cardNumber,
    setCardNumber,
    expiryDate,
    setExpiryDate,
    cvv,
    setCvv,
    cardholderName,
    setCardholderName,
    bankAccount,
    setBankAccount,
    accountName,
    setAccountName,
    phoneNumber,
    setPhoneNumber,
    provider,
    setProvider,

    showSimulation,
    simulationOutcome,
    setSimulationOutcome,
    simulationFailureCode,
    setSimulationFailureCode,

    handlePayment,
    handleCancel,
    resetForRetry,
    isProcessing,

    paymentComplete,
    paymentFailed,
    paymentCancelled,
    transactionId,
    failureReason,
    failureCode,
    retryAllowed,
  };
}

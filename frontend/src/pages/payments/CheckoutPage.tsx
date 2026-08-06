import { Toaster } from "react-hot-toast";
import { ArrowLeft, Loader2, XCircle } from "lucide-react";
import { useParams } from "react-router-dom";
import { formatMoney } from "@/utils/helper";
import { usePaymentCheckout } from "@/hooks/use-payment-checkout";
import { CheckoutForm } from "@/components/payment/CheckoutForm";
import { OrderSummary } from "@/components/payment/OrderSummary";
import { StatusScreen } from "@/components/payment/StatusScreen";
import { StripeProvider } from "@/components/payment/StripeProvider";

function PaymentCheckoutInner() {
  const { env, paymentIntentId } = useParams<{
    env: string;
    paymentIntentId: string;
  }>();

  const checkout = usePaymentCheckout({ paymentIntentId, env });
  const { intent, loadingIntent } = checkout;

  if (!paymentIntentId) {
    return <div>Invalid payment link</div>;
  }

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

  if (checkout.paymentComplete) {
    return (
      <StatusScreen
        variant="success"
        title="Payment successful"
        message={
          <>
            Your payment of{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {formatMoney(intent.currency, Number(intent.amount))}
            </span>{" "}
            has been processed.
          </>
        }
        details={
          <>
            <p className="text-xs text-muted-foreground">Payment ID</p>
            <p className="text-sm font-mono mt-1 text-foreground break-all">
              {paymentIntentId}
            </p>
          </>
        }
        primaryAction={{
          label: "Done",
          onClick: () => (window.location.href = "/"),
        }}
        secondaryAction={
          checkout.transactionId
            ? {
                label: "Report a dispute",
                onClick: () => {
                  window.location.href = `/report-dispute?transactionId=${checkout.transactionId}`;
                },
              }
            : undefined
        }
      />
    );
  }

  if (checkout.paymentFailed) {
    return (
      <StatusScreen
        variant="failure"
        title="Payment failed"
        message={
          checkout.failureReason || "Your payment could not be processed."
        }
        note={
          checkout.failureCode ? (
            <p className="text-xs text-muted-foreground mb-6">
              Error code:{" "}
              <span className="font-mono bg-surface border border-border px-2 py-1 rounded-md">
                {checkout.failureCode}
              </span>
            </p>
          ) : !checkout.retryAllowed ? (
            <div className="mb-4 p-4 bg-warning/15 border border-warning/30 rounded-xl">
              <p className="text-sm text-warning-foreground">
                This payment can't be retried. Please contact support for
                assistance.
              </p>
            </div>
          ) : null
        }
        primaryAction={
          checkout.retryAllowed
            ? { label: "Try again", onClick: checkout.resetForRetry }
            : undefined
        }
        secondaryAction={
          checkout.transactionId
            ? {
                label: "Report a dispute",
                onClick: () => {
                  window.location.href = `/report-dispute?transactionId=${checkout.transactionId}`;
                },
              }
            : undefined
        }
      />
    );
  }

  if (checkout.paymentCancelled) {
    return (
      <StatusScreen
        variant="neutral"
        title="Payment cancelled"
        message={
          <>
            Your payment of{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {formatMoney(intent.currency, Number(intent.amount))}
            </span>{" "}
            was cancelled and no charges were made.
          </>
        }
        details={
          <>
            <p className="text-xs text-muted-foreground">Payment ID</p>
            <p className="text-sm font-mono mt-1 text-foreground break-all">
              {paymentIntentId}
            </p>
          </>
        }
        primaryAction={{
          label: "Done",
          onClick: () => (window.location.href = "/"),
        }}
      />
    );
  }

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
          <div className="md:col-span-2">
            <OrderSummary intent={intent} />
          </div>

          <div className="md:col-span-3">
            <CheckoutForm
              env={env}
              isLive={checkout.isLive}
              availablePaymentMethods={checkout.availablePaymentMethods}
              showSimulation={checkout.showSimulation}
              paymentMethod={checkout.paymentMethod}
              setPaymentMethod={checkout.setPaymentMethod}
              cardNumber={checkout.cardNumber}
              setCardNumber={checkout.setCardNumber}
              expiryDate={checkout.expiryDate}
              setExpiryDate={checkout.setExpiryDate}
              cvv={checkout.cvv}
              setCvv={checkout.setCvv}
              cardholderName={checkout.cardholderName}
              setCardholderName={checkout.setCardholderName}
              bankAccount={checkout.bankAccount}
              setBankAccount={checkout.setBankAccount}
              accountName={checkout.accountName}
              setAccountName={checkout.setAccountName}
              phoneNumber={checkout.phoneNumber}
              setPhoneNumber={checkout.setPhoneNumber}
              provider={checkout.provider}
              setProvider={checkout.setProvider}
              simulationOutcome={checkout.simulationOutcome}
              setSimulationOutcome={checkout.setSimulationOutcome}
              simulationFailureCode={checkout.simulationFailureCode}
              setSimulationFailureCode={checkout.setSimulationFailureCode}
              isProcessing={checkout.isProcessing}
              isIntentProcessing={intent.status === "PROCESSING"}
              payLabel={`Pay ${intent.amount} ${intent.currency}`}
              onPay={checkout.handlePayment}
              onCancel={checkout.handleCancel}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function PaymentCheckout() {
  const { env } = useParams<{ env: string }>();
  return (
    <StripeProvider env={env}>
      <PaymentCheckoutInner />
    </StripeProvider>
  );
}

export default PaymentCheckout;

import { useState, useEffect, createContext, useContext, useMemo } from "react";
import {
  Menu,
  X,
  Copy,
  Check,
  Terminal,
  KeyRound,
  ShieldCheck,
  Webhook,
  Gauge,
  FlaskConical,
  Rocket,
  AlertTriangle,
  BookOpen,
} from "lucide-react";

type Env = "test" | "live";
const EnvContext = createContext<{ env: Env; setEnv: (e: Env) => void }>({
  env: "test",
  setEnv: () => {},
});
const useEnv = () => useContext(EnvContext);

const API_ROOT = "https://ebinum-payment.onrender.com/api/payments";

function useEnvValues() {
  const { env } = useEnv();
  return {
    env,
    key: env === "test" ? "sk_test_51H8...a92f" : "sk_live_51H8...a92f",
    base: `${API_ROOT}/v1/${env}`,
  };
}

function CodeBlock({
  code,
  lang = "bash",
  filename,
}: {
  code: string;
  lang?: string;
  filename?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 my-4">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800">
        <span className="text-xs font-mono text-slate-400">
          {filename || lang}
        </span>
        <button
          onClick={() => {
            navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-[13px] leading-relaxed">
        <code className="text-slate-200 font-mono whitespace-pre">{code}</code>
      </pre>
    </div>
  );
}

function EnvSwitch() {
  const { env, setEnv } = useEnv();
  return (
    <div className="inline-flex items-center bg-slate-100 rounded-full p-1 text-sm">
      {(["test", "live"] as Env[]).map((e) => (
        <button
          key={e}
          onClick={() => setEnv(e)}
          className={`px-3.5 py-1.5 rounded-full font-medium transition-colors ${
            env === e
              ? "bg-white shadow text-slate-900"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          {e === "test" ? "Test mode" : "Live mode"}
        </button>
      ))}
    </div>
  );
}

function Section({
  id,
  title,
  eyebrow,
  children,
}: {
  id: string;
  title: string;
  eyebrow?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 py-14 border-b border-slate-100 last:border-0"
    >
      {eyebrow && (
        <div className="text-xs font-semibold tracking-wide text-blue-600 uppercase mb-2">
          {eyebrow}
        </div>
      )}
      <h2 className="text-3xl font-bold text-slate-900 mb-6">{title}</h2>
      <div className="prose-docs max-w-none text-slate-700 leading-relaxed space-y-4">
        {children}
      </div>
    </section>
  );
}

function Callout({
  type = "note",
  children,
}: {
  type?: "note" | "warn";
  children: React.ReactNode;
}) {
  const styles =
    type === "warn"
      ? "bg-amber-50 border-amber-200 text-amber-900"
      : "bg-blue-50 border-blue-200 text-blue-900";
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm flex gap-3 ${styles}`}>
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

function Table({
  head,
  rows,
}: {
  head: string[];
  rows: (string | React.ReactNode)[][];
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 my-4">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-slate-500">
          <tr>
            {head.map((h) => (
              <th
                key={h}
                className="text-left font-medium px-4 py-2.5 border-b border-slate-200"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-slate-100 last:border-0">
              {r.map((c, j) => (
                <td
                  key={j}
                  className="px-4 py-2.5 align-top font-mono text-[13px] text-slate-700"
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const NAV = [
  {
    group: "Get started",
    items: [
      { id: "introduction", label: "Introduction", icon: BookOpen },
      { id: "quick-start", label: "Quick Start", icon: Terminal },
    ],
  },
  {
    group: "Auth",
    items: [
      { id: "authentication", label: "Authentication", icon: ShieldCheck },
      { id: "api-keys", label: "API Keys", icon: KeyRound },
    ],
  },
  {
    group: "Core concepts",
    items: [{ id: "payment-types", label: "Payment Types" }],
  },
  {
    group: "One-time payments",
    items: [
      { id: "create-payment-intent", label: "Create Payment Intent" },
      { id: "confirm-payment", label: "Confirm Payment" },
      { id: "process-payment", label: "Process Payment" },
      { id: "refunds", label: "Refunds" },
    ],
  },
  {
    group: "Recurring payments",
    items: [
      { id: "subscription-plans", label: "Subscription Plans" },
      { id: "subscription-lifecycle", label: "Subscription Lifecycle" },
      { id: "subscriptions", label: "Subscriptions" },
      { id: "invoices", label: "Invoices" },
      { id: "renewals-retries", label: "Renewals & Retries" },
      { id: "subscription-management", label: "Manage Subscription" },
    ],
  },
  {
    group: "Platform",
    items: [
      { id: "webhooks", label: "Webhooks", icon: Webhook },
      {
        id: "transaction-intelligence",
        label: "Transaction Intelligence",
        icon: Gauge,
      },
      { id: "errors", label: "Errors" },
      { id: "sdks", label: "SDKs" },
      { id: "rate-limits", label: "Rate Limits" },
    ],
  },
  {
    group: "Ship it",
    items: [
      { id: "testing", label: "Testing", icon: FlaskConical },
      { id: "going-live", label: "Going Live", icon: Rocket },
    ],
  },
];
const FLAT_IDS = NAV.flatMap((g) => g.items.map((i) => i.id));

export default function DocsPage() {
  const [env, setEnv] = useState<Env>("test");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeId, setActiveId] = useState(FLAT_IDS[0]);
  const ctxValue = useMemo(() => ({ env, setEnv }), [env]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        });
      },
      { rootMargin: "-15% 0px -70% 0px", threshold: 0 },
    );
    FLAT_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  return (
    <EnvContext.Provider value={ctxValue}>
      <div className="min-h-screen bg-white">
        {/* TOP BAR */}
        <header className="sticky top-0 z-40 h-16 border-b border-slate-200 bg-white/90 backdrop-blur-xl">
          <div className="h-full px-4 md:px-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                className="lg:hidden p-2 -ml-2"
                onClick={() => setMobileNavOpen(!mobileNavOpen)}
                aria-label="Toggle navigation"
              >
                {mobileNavOpen ? (
                  <X className="w-5 h-5" />
                ) : (
                  <Menu className="w-5 h-5" />
                )}
              </button>
              <a href="/" className="flex items-center gap-2">
                <img src="/ebinum-logo.svg" alt="EBINUM" className="h-6" />
                <span className="text-slate-300">/</span>
                <span className="font-semibold text-slate-700">Docs</span>
              </a>
            </div>
            <div className="hidden sm:block">
              <EnvSwitch />
            </div>
          </div>
        </header>

        <div className="max-w-350 mx-auto flex">
          {/* SIDEBAR */}
          <aside
            className={`fixed lg:sticky top-16 z-30 h-[calc(100vh-4rem)] w-72 shrink-0 overflow-y-auto border-r border-slate-200 bg-white px-4 py-6 transition-transform lg:translate-x-0 ${
              mobileNavOpen
                ? "translate-x-0"
                : "-translate-x-full lg:translate-x-0"
            }`}
          >
            <div className="sm:hidden mb-6">
              <EnvSwitch />
            </div>
            <nav className="space-y-6">
              {NAV.map((group) => (
                <div key={group.group}>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2 px-2">
                    {group.group}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((item) => (
                      <a
                        key={item.id}
                        href={`#${item.id}`}
                        onClick={() => setMobileNavOpen(false)}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm transition-colors ${
                          activeId === item.id
                            ? "bg-blue-50 text-blue-700 font-medium"
                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        }`}
                      >
                        {item.label}
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </nav>
          </aside>

          {/* CONTENT */}
          <main className="flex-1 min-w-0 px-4 md:px-10 py-10 max-w-3xl">
            <IntroductionSection />
            <QuickStartSection />
            <AuthenticationSection />
            <ApiKeysSection />

            {/* PAYMENT MODELS */}
            <PaymentTypesSection />

            {/* ONE-TIME PAYMENTS */}
            <CreateIntentSection />
            <ConfirmSection />
            <ProcessSection />
            <RefundsSection />

            {/* RECURRING PAYMENTS */}
            <SubscriptionPlansSection />
            <SubscriptionLifecycleSection />
            <SubscriptionsSection />
            <InvoicesSection />
            <RenewalsRetriesSection />
            <SubscriptionManagementSection />

            {/* PLATFORM */}
            <WebhooksSection />
            <RiskSection />
            <ErrorsSection />
            <SdksSection />
            <RateLimitsSection />

            {/* SHIP IT */}
            <TestingSection />
            <GoingLiveSection />
          </main>
        </div>
      </div>
    </EnvContext.Provider>
  );
}

function IntroductionSection() {
  return (
    <Section id="introduction" title="Introduction" eyebrow="Overview">
      <p>
        EBINUM is a payment API built around a simple idea: every payment
        carries intelligence.
      </p>

      <p>
        The platform supports two payment models:{" "}
        <strong>one-time payments</strong> and{" "}
        <strong>recurring payments</strong>. Both ultimately use the same
        payment processing infrastructure, risk engine, transaction
        intelligence, gateway integrations, and financial consistency controls.
      </p>

      <div className="grid sm:grid-cols-2 gap-4 mt-6">
        <div className="rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-600 mb-2">
            One-time
          </div>

          <div className="font-semibold text-slate-900 mb-2">ONE_TIME</div>

          <p className="text-sm text-slate-600 mb-4">
            Designed for individual purchases where the customer makes a single
            payment.
          </p>

          <code className="text-xs text-slate-500">
            PaymentIntent → Transaction
          </code>
        </div>

        <div className="rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-purple-600 mb-2">
            Recurring
          </div>

          <div className="font-semibold text-slate-900 mb-2">RECURRING</div>

          <p className="text-sm text-slate-600 mb-4">
            Designed for ongoing billing relationships where a customer is
            charged repeatedly according to a subscription plan.
          </p>

          <code className="text-xs text-slate-500">
            Plan → Subscription → Invoice → PaymentIntent → Transaction
          </code>
        </div>
      </div>

      <h3 className="text-xl font-semibold text-slate-900 pt-6">
        One payment infrastructure
      </h3>

      <p>
        Recurring billing does not create a second payment engine. Each billing
        cycle eventually produces a PaymentIntent that enters the same payment
        processing pipeline used by one-time payments.
      </p>

      <CodeBlock
        code={`ONE_TIME

Merchant
   │
   ▼
PaymentIntent
   │
   ▼
Risk Engine
   │
   ▼
Payment Gateway
   │
   ▼
Transaction


RECURRING

Subscription Plan
   │
   ▼
Subscription
   │
   ▼
Invoice
   │
   ▼
PaymentIntent
   │
   ▼
Risk Engine
   │
   ▼
Payment Gateway
   │
   ▼
Transaction`}
        lang="text"
        filename="Payment models"
      />

      <div className="grid sm:grid-cols-2 gap-4 mt-6">
        <div className="rounded-xl border border-slate-200 p-4">
          <div className="font-semibold text-slate-900 mb-1">Base URL</div>

          <code className="text-sm text-slate-600 break-all">{API_ROOT}</code>
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <div className="font-semibold text-slate-900 mb-1">Environment</div>

          <p className="text-sm text-slate-600">
            Test and live environments are isolated. The environment is
            represented by both the API path and API key.
          </p>
        </div>
      </div>
    </Section>
  );
}

function QuickStartSection() {
  const { base, key } = useEnvValues();
  const code = `import axios from "axios";

const ebinum = axios.create({
  baseURL: "${base}",
  headers: { Authorization: \`Bearer ${key}\` },
});

// 1. Create a payment intent
const { data: intent } = await ebinum.post(
  "/create-intent",
  { amount: 5000, currency: "EUR", metadata: { product: "Pro plan" } },
  { headers: { "Idempotency-Key": crypto.randomUUID() } }
);

// 2. Confirm it (customer-facing, no API key required)
await ebinum.post(\`/confirm-intent/\${intent.data.paymentIntentId}\`);

// 3. Process the payment
const { data: payment } = await ebinum.post(
  \`/process-payment/\${intent.data.paymentIntentId}\`,
  { paymentMethod: "CARD", cardLast4: "4242", cardBrand: "VISA" },
  { headers: { "Idempotency-Key": crypto.randomUUID() } }
);

console.log(payment.data.status); // "SUCCEEDED"`;

  const recurringCode = `// Recurring billing follows the subscription lifecycle:
//
// Subscription Plan
//       ↓
// Subscription
//       ↓
// Invoice
//       ↓
// PaymentIntent
//       ↓
// Payment Processing
//
// Future payment attempts are generated by the recurring billing system.`;

  return (
    <Section id="quick-start" title="Quick Start" eyebrow="5 minutes">
      <p>
        EBINUM supports two payment flows. For a{" "}
        <strong>one-time payment</strong>, create a PaymentIntent, confirm it,
        and process the payment. For a <strong>recurring payment</strong>,
        create a subscription plan, create the customer's subscription, and let
        EBINUM generate and process future billing cycles.
      </p>

      <h3 className="text-lg font-semibold text-slate-900 pt-4">
        One-time payment
      </h3>

      <p>
        Create and process are merchant-authenticated and require an{" "}
        <code>Idempotency-Key</code>. Confirm is customer-facing and
        deliberately doesn't require your API key, since it's typically called
        from the checkout page, not your backend.
      </p>

      <CodeBlock code={code} lang="typescript" filename="one-time-payment.ts" />

      <h3 className="text-lg font-semibold text-slate-900 pt-4">
        Recurring payment
      </h3>

      <p>
        Recurring billing is not a single API call. It's a lifecycle: define a{" "}
        <a href="#subscription-plans" className="underline font-medium">
          subscription plan
        </a>
        , subscribe a customer to it, and let EBINUM generate invoices and
        payment intents as each billing period comes due. See{" "}
        <a href="#subscription-lifecycle" className="underline font-medium">
          Subscription Lifecycle
        </a>{" "}
        for the full flow.
      </p>

      <CodeBlock
        code={recurringCode}
        lang="typescript"
        filename="recurring-payment.ts"
      />

      <Callout>
        In test mode, step 3 of a one-time payment accepts a{" "}
        <code>simulation</code> object so you can force a specific outcome
        without touching a real card network. See{" "}
        <a href="#testing" className="underline font-medium">
          Testing
        </a>
        .
      </Callout>
    </Section>
  );
}

function AuthenticationSection() {
  const { key } = useEnvValues();
  return (
    <Section id="authentication" title="Authentication" eyebrow="Auth">
      <p>
        Merchant-authenticated endpoints expect a bearer token with your secret
        key. The key's prefix — <code>sk_test_</code> or <code>sk_live_</code> —
        tells EBINUM which environment to run the request in; you never set
        environment separately.
      </p>
      <CodeBlock
        code={`Authorization: Bearer ${key}`}
        lang="http"
        filename="Header"
      />
      <Table
        head={["Endpoint type", "Auth required"]}
        rows={[
          [
            "Create intent, refunds, disputes, webhook config",
            "Yes — merchant secret key",
          ],
          [
            "Confirm intent, process payment, cancel intent",
            "No — called from the customer-facing checkout",
          ],
          ["Get payment intent (read)", "No"],
        ]}
      />
      <Callout type="warn">
        A request to a <code>/v1/live/...</code> path with a{" "}
        <code>sk_test_</code> key (or vice versa) is rejected — the path and the
        key's environment must match.
      </Callout>
    </Section>
  );
}

function ApiKeysSection() {
  return (
    <Section id="api-keys" title="API Keys" eyebrow="Auth">
      <p>
        Every merchant gets a default test key automatically. Live keys are
        gated behind KYC approval — you can generate one from the dashboard once
        your account is verified.
      </p>
      <Table
        head={["Key type", "Prefix", "Works when"]}
        rows={[
          ["Test", "sk_test_...", "Always, unless the account is suspended"],
          [
            "Live",
            "sk_live_...",
            "Account is KYC-verified and not in test or suspended mode",
          ],
        ]}
      />
      <p>
        You can hold up to 5 active user-created keys per environment; creating
        a 6th automatically revokes the oldest. Keys are shown once, at creation
        — store them the moment you see them.
      </p>
      <Callout type="warn">
        Treat live keys like production database credentials. Never ship one in
        client-side code — only test keys used purely for read endpoints should
        ever reach the browser.
      </Callout>
    </Section>
  );
}

function PaymentTypesSection() {
  return (
    <Section id="payment-types" title="Payment Types" eyebrow="Core concepts">
      <p>
        EBINUM supports both one-time and recurring payments. The distinction is
        important because the business lifecycle is different even though the
        final payment execution path is shared.
      </p>

      <Table
        head={["Type", "Use case", "Primary lifecycle"]}
        rows={[
          [
            "ONE_TIME",
            "Single customer purchase",
            "PaymentIntent → Transaction",
          ],
          [
            "RECURRING",
            "Subscription billing",
            "Plan → Subscription → Invoice → PaymentIntent → Transaction",
          ],
        ]}
      />

      <h3 className="text-xl font-semibold text-slate-900 mt-8">ONE_TIME</h3>

      <p>
        A one-time payment represents an individual purchase. The merchant
        creates a PaymentIntent, confirms it, and processes the payment.
      </p>

      <CodeBlock
        code={`{
  "amount": 5000,
  "currency": "EUR",
  "paymentType": "ONE_TIME",
  "description": "Order #1042"
}`}
        lang="json"
        filename="One-time payment"
      />

      <h3 className="text-xl font-semibold text-slate-900 mt-8">RECURRING</h3>

      <p>
        A recurring payment represents an ongoing billing relationship. The
        merchant first defines a subscription plan. A customer then subscribes
        to that plan. Each billing cycle produces an invoice, which is settled
        through a PaymentIntent.
      </p>

      <CodeBlock
        code={`{
  "paymentType": "RECURRING",
  "subscriptionId": "sub_8Kp...",
  "metadata": {
    "invoiceId": "inv_...",
    "isRecurring": true
  }
}`}
        lang="json"
        filename="Recurring payment"
      />

      <h3 className="text-xl font-semibold text-slate-900 mt-8">
        Shared payment execution
      </h3>

      <p>
        Once a recurring invoice produces a PaymentIntent, the payment follows
        the same processing path as a one-time payment. This means recurring
        payments benefit from the same idempotency, risk evaluation, gateway
        integration, transaction intelligence, and payment finalization
        mechanisms.
      </p>

      <Callout>
        <strong>Important:</strong> recurring billing is a higher-level billing
        lifecycle built on top of EBINUM's existing payment infrastructure. It
        does not require a separate payment processor.
      </Callout>
    </Section>
  );
}

function SubscriptionPlansSection() {
  const { base } = useEnvValues();

  const create = `POST ${base}/subscription/plans
Authorization: Bearer sk_test_...
Content-Type: application/json

{
  "name": "Pro",
  "description": "Professional plan",
  "amount": 2900,
  "currency": "EUR",
  "interval": "MONTHLY",
  "trialPeriodDays": 14,
  "setupFee": 0,
  "features": [
    "Unlimited projects",
    "Priority support"
  ]
}`;

  const response = `{
  "success": true,
  "data": {
    "id": "plan_8Kp...",
    "name": "Pro",
    "amount": 2900,
    "currency": "EUR",
    "interval": "MONTHLY",
    "trialPeriodDays": 14,
    "setupFee": 0,
    "status": "ACTIVE",
    "environment": "TEST"
  }
}`;

  return (
    <Section
      id="subscription-plans"
      title="Subscription Plans"
      eyebrow="Recurring payments"
    >
      <p>
        A subscription plan defines the commercial terms used by recurring
        billing. Plans belong to a merchant and an environment.
      </p>

      <Table
        head={["Field", "Description"]}
        rows={[
          ["name", "Customer-facing plan name"],
          ["description", "Optional description"],
          ["amount", "Amount charged for each billing period"],
          ["currency", "Currency used for the recurring charge"],
          ["interval", "Billing interval"],
          ["trialPeriodDays", "Optional free-trial period"],
          ["setupFee", "Optional one-time setup fee"],
          ["features", "List of plan features"],
          ["metadata", "Additional merchant-defined metadata"],
          ["status", "ACTIVE or another supported plan status"],
          ["environment", "TEST or LIVE"],
        ]}
      />

      <CodeBlock code={create} lang="http" filename="Create plan" />
      <CodeBlock code={response} lang="json" filename="Response · 201" />

      <h3 className="text-lg font-semibold text-slate-900 pt-4">
        Listing plans
      </h3>

      <p>
        Plans are scoped to the merchant and environment. By default, inactive
        plans are excluded from the result.
      </p>

      <CodeBlock
        code={`GET ${base}/subscription/plans
Authorization: Bearer sk_test_...`}
        lang="http"
        filename="List plans"
      />

      <h3 className="text-lg font-semibold text-slate-900 pt-4">
        Updating a plan
      </h3>

      <p>
        Existing plans can be updated for supported commercial fields such as
        name, description, amount, interval, trial period, setup fee, status,
        and features.
      </p>

      <Callout>
        Plan operations are merchant-scoped and environment-scoped. A test plan
        cannot accidentally be read or modified through the live environment.
      </Callout>
    </Section>
  );
}

function SubscriptionLifecycleSection() {
  return (
    <Section
      id="subscription-lifecycle"
      title="Subscription Lifecycle"
      eyebrow="Recurring payments"
    >
      <p>
        A subscription represents an ongoing billing relationship between a
        merchant and a customer. The subscription references a plan and drives
        the creation of invoices for future billing periods.
      </p>

      <CodeBlock
        code={`Subscription Plan
       │
       ▼
   Subscription
       │
       ├──────────────┐
       │              │
       ▼              ▼
   Billing Due     Trial Period
       │              │
       ▼              │
     Invoice ◄────────┘
       │
       ▼
 PaymentIntent
       │
       ▼
 Payment Processing
       │
       ├───────────────┐
       │               │
       ▼               ▼
   Succeeded         Failed
       │               │
       ▼               ▼
 Transaction      Retry / Action
       │
       ▼
payment.intent.finalized
       │
       ▼
Subscription + Invoice State`}
        lang="text"
        filename="Subscription lifecycle"
      />

      <h3 className="text-lg font-semibold text-slate-900 pt-4">
        Why PaymentIntent remains central
      </h3>

      <p>
        The subscription service does not need to implement a second payment
        execution mechanism. When a billing cycle becomes payable, the resulting
        invoice is connected to a PaymentIntent. That PaymentIntent enters the
        normal payment pipeline.
      </p>

      <Callout>
        The subscription lifecycle and payment lifecycle are intentionally
        separated. Payment execution can complete asynchronously while the
        subscription service consumes the resulting payment-finalization event
        and updates billing state.
      </Callout>
    </Section>
  );
}

function SubscriptionsSection() {
  return (
    <Section
      id="subscriptions"
      title="Subscriptions"
      eyebrow="Recurring payments"
    >
      <p>
        A subscription connects a customer to a subscription plan. The plan
        defines the commercial terms while the subscription represents the
        customer's active billing relationship.
      </p>

      <Table
        head={["Concept", "Responsibility"]}
        rows={[
          ["Plan", "Defines price, interval, trial, setup fee, and features"],
          ["Subscription", "Represents the customer's billing relationship"],
          ["Invoice", "Represents a billing-period amount due"],
          ["PaymentIntent", "Represents the payment attempt for the invoice"],
          ["Transaction", "Records the resulting financial transaction"],
        ]}
      />

      <CodeBlock
        code={`Plan
  │
  └── Subscription
        │
        ├── Invoice #1
        │      └── PaymentIntent
        │             └── Transaction
        │
        ├── Invoice #2
        │      └── PaymentIntent
        │             └── Transaction
        │
        └── Invoice #3
               └── PaymentIntent
                      └── Transaction`}
        lang="text"
        filename="Subscription relationship"
      />

      <p>
        Each billing period is independently represented. This allows EBINUM to
        retain payment-level intelligence and transaction history instead of
        treating the entire subscription as one transaction.
      </p>

      <Callout type="warn">
        Do not model a subscription itself as a transaction. The subscription is
        the billing relationship; individual invoices and payment attempts
        represent the financial activity.
      </Callout>
    </Section>
  );
}

function InvoicesSection() {
  return (
    <Section id="invoices" title="Invoices" eyebrow="Recurring payments">
      <p>
        An invoice represents an amount due for a specific subscription billing
        period. It acts as the bridge between the subscription lifecycle and the
        payment lifecycle.
      </p>

      <CodeBlock
        code={`Subscription
     │
     ▼
   Invoice
     │
     ├── amount
     ├── currency
     ├── billing period
     ├── due date
     └── status
          │
          ▼
    PaymentIntent
          │
          ▼
      Transaction`}
        lang="text"
        filename="Invoice architecture"
      />

      <Table
        head={["Object", "Purpose"]}
        rows={[
          ["Subscription", "Determines why the customer is being billed"],
          ["Invoice", "Determines what is currently owed"],
          ["PaymentIntent", "Attempts to collect the invoice amount"],
          ["Transaction", "Records successful financial movement"],
        ]}
      />

      <p>
        A failed payment does not mean the invoice disappears. The invoice
        remains part of the subscription billing history and can be associated
        with subsequent retry attempts.
      </p>

      <Callout>
        Payment finalization is asynchronous. The subscription system should
        treat the payment-finalization event as the authoritative signal for
        transitioning invoice and subscription billing state.
      </Callout>
    </Section>
  );
}

function RenewalsRetriesSection() {
  return (
    <Section
      id="renewals-retries"
      title="Renewals & Retries"
      eyebrow="Recurring payments"
    >
      <p>
        Recurring billing is asynchronous. A renewal creates or attempts to
        settle the invoice through a PaymentIntent. The subscription service
        does not need to remain inside the payment request itself to learn the
        final result.
      </p>

      <CodeBlock
        code={`Billing Scheduler
       │
       ▼
     Invoice
       │
       ▼
 PaymentIntent
       │
       ▼
 Payment Service
       │
       ├───────────────┐
       │               │
       ▼               ▼
  Succeeded          Failed
       │               │
       └───────┬───────┘
               ▼
     payment.intent.finalized
               │
               ▼
       Kafka: payments.events
               │
               ▼
 Subscription Event Consumer
               │
               ▼
CustomerSubscriptionService
               │
               ▼
Invoice / Subscription State`}
        lang="text"
        filename="Renewal event flow"
      />

      <h3 className="text-lg font-semibold text-slate-900 pt-4">
        Payment finalization event
      </h3>

      <p>
        The subscription consumer listens to the <code>payments.events</code>{" "}
        Kafka topic and handles the <code>payment.intent.finalized</code> event.
      </p>

      <CodeBlock
        code={`{
  "type": "payment.intent.finalized",
  "data": {
    "paymentIntentId": "pi_...",
    "subscriptionId": "sub_...",
    "merchantId": "mer_...",
    "merchantUserId": "usr_...",
    "succeeded": true
  }
}`}
        lang="json"
        filename="Payment finalization event"
      />

      <p>
        This separation prevents the payment service from having to directly
        manage subscription state while a payment is being executed.
      </p>

      <Callout>
        Failed renewal attempts can be handled by the subscription lifecycle
        independently of the payment execution path. This gives the billing
        system room to implement retry and recovery policies without coupling
        them to the payment gateway request.
      </Callout>
    </Section>
  );
}

function SubscriptionManagementSection() {
  return (
    <Section
      id="subscription-management"
      title="Manage Subscription"
      eyebrow="Recurring payments"
    >
      <p>
        Subscription management covers changes to an existing billing
        relationship rather than the creation of individual payment
        transactions.
      </p>

      <Table
        head={["Operation", "Effect"]}
        rows={[
          [
            "Change plan",
            "Changes the commercial plan used for future billing",
          ],
          ["Pause", "Temporarily stops future billing according to policy"],
          ["Resume", "Restores billing for a paused subscription"],
          [
            "Cancel",
            "Stops future billing while preserving historical records",
          ],
          [
            "Update customer",
            "Changes the customer information associated with billing",
          ],
        ]}
      />

      <h3 className="text-lg font-semibold text-slate-900 pt-4">
        Historical integrity
      </h3>

      <p>
        Managing a subscription should not rewrite historical transactions.
        Previous invoices and PaymentIntents represent events that already
        occurred and should remain immutable from a financial-history
        perspective.
      </p>

      <CodeBlock
        code={`Subscription
   │
   ├── Historical Invoice
   │      └── Historical PaymentIntent
   │
   ├── Historical Invoice
   │      └── Historical PaymentIntent
   │
   └── Current Subscription State
          │
          └── Future billing behavior`}
        lang="text"
        filename="Subscription history"
      />

      <Callout type="warn">
        Changing a subscription should affect future billing behavior. It should
        not mutate already-settled transactions or retroactively change the
        financial history of previous billing periods.
      </Callout>
    </Section>
  );
}

function CreateIntentSection() {
  const { base } = useEnvValues();
  const req = `POST ${base}/create-intent
Authorization: Bearer sk_test_...
Idempotency-Key: 8f14e45f-ceea-467e-9575-...
Content-Type: application/json

{
  "amount": 5000,
  "currency": "EUR",
  "description": "Order #1042",
  "merchantCustomerRef": "cus_9F2a",
  "metadata": { "product": "Pro plan" }
}`;
  const res = `{
  "success": true,
  "environment": "test",
  "data": {
    "paymentIntentId": "pi_3Nq...",
    "amount": 5000,
    "currency": "EUR",
    "status": "REQUIRES_CONFIRMATION",
    "expiresAt": "2026-07-21T15:04:00.000Z"
  }
}`;
  return (
    <Section id="create-payment-intent" title="Create Payment Intent">
      <p>
        Starts a payment. Requires an <code>Idempotency-Key</code> header —
        retrying the same key returns the original result instead of creating a
        duplicate intent. Intents expire 60 minutes after creation.
      </p>
      <CodeBlock code={req} lang="http" filename="Request" />
      <CodeBlock code={res} lang="json" filename="Response · 201" />
      <Table
        head={["Field", "Type", "Notes"]}
        rows={[
          ["amount", "integer", "Required. Minor units (cents)."],
          [
            "currency",
            "string",
            "Defaults to your account currency for this environment.",
          ],
          ["description", "string", "Optional, shown on the intent."],
          [
            "bankAccountNumber / senderName",
            "string",
            "Optional, used for bank-transfer risk context.",
          ],
          [
            "merchantCustomerRef",
            "string",
            "Your own customer ID, echoed back on webhooks.",
          ],
          ["metadata", "object", "Freeform key/value data."],
        ]}
      />
      <Callout>
        Live-mode requests also require your account to be KYC-verified and out
        of test mode — otherwise the intent is rejected before it's created.
      </Callout>
    </Section>
  );
}

function ConfirmSection() {
  const { base } = useEnvValues();
  const req = `POST ${base}/confirm-intent/pi_3Nq...`;
  const res = `{
  "success": true,
  "environment": "test",
  "data": {
    "id": "pi_3Nq...",
    "status": "PROCESSING",
    "confirmedAt": "2026-07-21T14:32:11.000Z",
    "environment": "TEST"
  }
}`;
  return (
    <Section id="confirm-payment" title="Confirm Payment">
      <p>
        Moves an intent from <code>REQUIRES_CONFIRMATION</code> to{" "}
        <code>PROCESSING</code>. No API key needed — this is meant to be called
        directly from your checkout UI once the customer commits.
      </p>
      <CodeBlock code={req} lang="http" filename="Request" />
      <CodeBlock code={res} lang="json" filename="Response · 200" />
      <p className="text-sm text-slate-500">
        Calling this twice, on an already-confirmed or expired intent, returns a
        400 explaining exactly which state it's in —{" "}
        <code>already processing</code>, <code>already succeeded</code>, or{" "}
        <code>expired</code>.
      </p>
    </Section>
  );
}

function ProcessSection() {
  const { base } = useEnvValues();
  const req = `POST ${base}/process-payment/pi_3Nq...
Idempotency-Key: 3fa85f64-5717-4562-b3fc-...
Content-Type: application/json

{
  "paymentMethod": "CARD",
  "cardLast4": "4242",
  "cardBrand": "VISA"
}`;
  const res = `{
  "success": true,
  "environment": "test",
  "data": {
    "transactionId": "txn_8Kp...",
    "status": "SUCCEEDED",
    "amount": 5000,
    "fee": 145.3,
    "netAmount": 4854.7,
    "failureReason": null,
    "failureCode": null,
    "intelligence": {
      "risk": {
        "score": 12,
        "level": "LOW",
        "recommendation": "APPROVE",
        "signals": [],
        "summary": { "total_signals": 3, "critical_signals": 0, "high_signals": 0 },
        "rulesTriggered": []
      }
    }
  }
}`;
  return (
    <Section id="process-payment" title="Process Payment">
      <p>
        Runs the payment through the risk engine and the payment rail, and
        settles funds to your balance on success. Also requires an{" "}
        <code>Idempotency-Key</code>. This is the step where the final risk
        score is calculated — the score you saw on intent creation was only a
        quick pre-estimate.
      </p>
      <CodeBlock code={req} lang="http" filename="Request" />
      <CodeBlock code={res} lang="json" filename="Response · 200" />
      <Table
        head={["Field", "Notes"]}
        rows={[
          ["paymentMethod", `"CARD" or "BANK_TRANSFER"`],
          ["cardLast4 / cardBrand", "Required for CARD"],
          ["senderBankName / senderAccountLast4", "Required for BANK_TRANSFER"],
          ["simulation", "Test mode only — see Testing"],
        ]}
      />
      <Callout type="warn">
        If the risk engine returns <code>BLOCKED</code>, the request fails with
        a 400 and no transaction or balance change is created — this is a hard
        stop, not a soft warning.
      </Callout>
    </Section>
  );
}

function RefundsSection() {
  const { base } = useEnvValues();
  const create = `POST ${base}/refund
Authorization: Bearer sk_test_...
Content-Type: application/json

{
  "transactionId": "txn_8Kp...",
  "amount": 5000,
  "reason": "requested_by_customer",
  "notes": "Customer changed their mind"
}`;
  return (
    <Section id="refunds" title="Refunds">
      <p>All refund endpoints require your merchant secret key.</p>
      <Table
        head={["Method", "Path", "Purpose"]}
        rows={[
          ["POST", "/refund", "Create a refund against a transaction"],
          [
            "GET",
            "/get-refunds",
            "List refunds, filterable by status, transactionId, date range",
          ],
          ["GET", "/get-refund/:id", "Fetch a single refund"],
        ]}
      />
      <CodeBlock code={create} lang="http" filename="Create a refund" />
      <p>
        Omit <code>amount</code> to refund the full transaction. Partial refunds
        are supported by passing a smaller amount.
      </p>
    </Section>
  );
}

function WebhooksSection() {
  const { base } = useEnvValues();
  const configure = `POST ${base}/configure
Authorization: Bearer sk_test_...
Content-Type: application/json

{
  "url": "https://yourapp.com/webhooks/ebinum",
  "events": ["payment.succeeded", "payment.failed", "payment.refunded"]
}`;
  const verify = `import crypto from "crypto";

function verifyEbinumWebhook(payload: string, timestamp: number, signature: string, secret: string) {
  const tolerance = 300; // 5 minutes — reject old/replayed requests
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > tolerance) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(\`\${timestamp}.\${payload}\`)
    .digest("hex");

  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

// In your webhook route, using the RAW request body:
const signature = req.headers["x-webhook-signature"];
const timestamp = Number(req.headers["x-webhook-timestamp"]);
const isValid = verifyEbinumWebhook(rawBody, timestamp, signature, YOUR_WEBHOOK_SECRET);`;
  return (
    <Section id="webhooks" title="Webhooks" eyebrow="Async events">
      <p>
        Configure a webhook URL per environment and subscribe to the events you
        care about. Deliveries retry on failure with backoff (1m, 5m, 15m, 1h,
        24h) for up to 5 attempts, then are marked <code>FAILED</code>.
      </p>
      <CodeBlock code={configure} lang="http" filename="Configure a webhook" />
      <Table
        head={["Event", "Fires when"]}
        rows={[
          ["payment.intent.created", "A new payment intent is created"],
          ["payment.succeeded", "A payment settles successfully"],
          ["payment.failed", "A payment fails or is blocked"],
          ["payment.cancelled", "An intent is cancelled before processing"],
          ["payment.refunded", "A refund is created or finalized"],
          [
            "dispute.opened / dispute.won / dispute.lost",
            "A dispute changes lifecycle state",
          ],
        ]}
      />
      <Callout>
        Recurring billing also uses internal payment-finalization events. These
        are not automatically merchant-facing webhooks. For example, the payment
        service publishes <code>payment.intent.finalized</code> internally so
        the subscription service can reconcile invoice and subscription state
        through Kafka. Merchant-facing <code>subscription.*</code> and{" "}
        <code>invoice.*</code> webhook events are planned but not yet published
        — don't build against event names that aren't listed above.
      </Callout>
      <h3 className="text-lg font-semibold text-slate-900 pt-2">
        Verifying signatures
      </h3>
      <p>
        Every delivery includes <code>X-Webhook-Signature</code>,{" "}
        <code>X-Webhook-Timestamp</code>, <code>X-Webhook-Event</code>, and{" "}
        <code>X-Webhook-ID</code> headers. The signature is an HMAC-SHA256 of{" "}
        <code>{"`${timestamp}.${payload}`"}</code>, computed with your webhook
        secret — verify it against the <strong>raw</strong> request body, before
        any JSON parsing, or the signature won't match.
      </p>
      <CodeBlock code={verify} lang="typescript" filename="verify-webhook.ts" />
      <Callout type="warn">
        Requests older than 5 minutes are rejected by design, to prevent replay
        attacks — make sure your server clock is in sync (NTP).
      </Callout>
    </Section>
  );
}

function RiskSection() {
  return (
    <Section
      id="transaction-intelligence"
      title="Transaction Intelligence"
      eyebrow="Risk engine"
    >
      <p>
        Every payment carries an <code>intelligence.risk</code> object, both as
        a quick pre-estimate on intent creation and as a final score once it's
        processed. Nothing about the decision is a black box — you get the
        score, the level, what triggered it, and what EBINUM recommends.
      </p>
      <Table
        head={["Field", "Meaning"]}
        rows={[
          ["score", "0–100. Higher is riskier."],
          ["level", `"LOW" · "MEDIUM" · "HIGH" · "BLOCKED"`],
          ["recommendation", `"APPROVE" · "REVIEW" · "BLOCK"`],
          [
            "signals",
            "The individual risk signals that fired, e.g. velocity, device, IP reputation",
          ],
          ["rulesTriggered", "Named rules that contributed to the score"],
          [
            "summary",
            "Counts of total / critical / high signals, for quick triage in your dashboard",
          ],
        ]}
      />
      <Callout>
        A <code>BLOCKED</code> result stops the payment before it settles —
        there's no transaction record and no balance change, only the failed
        attempt in your intelligence logs.
      </Callout>
    </Section>
  );
}

function ErrorsSection() {
  return (
    <Section id="errors" title="Errors">
      <p>Errors share a consistent shape:</p>
      <CodeBlock
        code={`{
  "success": false,
  "error": "Amount 600000 exceeds tier limit 500000"
}`}
        lang="json"
      />
      <Table
        head={["Status", "Meaning"]}
        rows={[
          [
            "400",
            "Validation failure, business rule rejection (limits, KYC, expired intent, wrong state)",
          ],
          ["401", "Missing or invalid API key"],
          [
            "403",
            "Valid key, but not permitted for this action (e.g. merchant auth required)",
          ],
          ["404", "Resource not found"],
          ["429", "Rate limit exceeded — see Rate Limits"],
          [
            "502",
            "Upstream/gateway failure — safe to retry with the same Idempotency-Key",
          ],
        ]}
      />
      <h3 className="text-lg font-semibold text-slate-900 pt-2">
        Payment failure codes
      </h3>
      <p>
        When a processed payment fails (<code>status: "FAILED"</code>), the
        response includes a <code>failureCode</code>:
      </p>
      <Table
        head={["Code", "Meaning"]}
        rows={[
          ["INSUFFICIENT_FUNDS", "Account has insufficient funds"],
          ["CARD_DECLINED", "Declined by the issuing bank"],
          ["INVALID_CARD", "Card details are invalid"],
          ["EXPIRED_CARD", "Card has expired"],
          ["NETWORK_ERROR", "Transient network error during processing"],
          ["FRAUD_SUSPECTED", "Flagged as likely fraudulent"],
          ["RISK_BLOCKED", "Blocked by the risk engine"],
          ["GATEWAY_ERROR", "Unexpected error at the payment gateway"],
        ]}
      />
      <p className="text-sm text-slate-500">
        In live mode, failure reasons are intentionally generic (
        <em>"Payment could not be completed"</em>) to avoid leaking card network
        detail to end users — the specific code is still returned for your own
        logging.
      </p>
    </Section>
  );
}

function SdksSection() {
  return (
    <Section id="sdks" title="SDKs">
      <p>
        There's no published SDK yet — every example on this page is plain REST
        over HTTPS, callable from any language with an HTTP client. We're using{" "}
        <code>axios</code> in the examples above purely for readability.
      </p>
      <Callout>
        Official JS/TS and Python SDKs are on the roadmap. Until then, the API
        surface is small and stable enough to wrap yourself in a few lines — see
        Quick Start.
      </Callout>
    </Section>
  );
}

function RateLimitsSection() {
  return (
    <Section id="rate-limits" title="Rate Limits">
      <p>
        Limits are enforced per IP and per merchant, independently, on the
        endpoints below. Both must pass.
      </p>
      <Table
        head={["Endpoint", "Per IP", "Per merchant"]}
        rows={[
          ["create-intent", "300 / min", "300 / min"],
          ["confirm-intent", "300 / min", "—"],
          ["process-payment", "300 / min", "1,000 / min"],
        ]}
      />
      <p>
        A 429 response includes no <code>Retry-After</code> body detail today —
        treat it as "back off and retry shortly," ideally with jitter.
      </p>
    </Section>
  );
}

function TestingSection() {
  const { base } = useEnvValues();
  const forceFail = `POST ${base}/process-payment/pi_3Nq...
Idempotency-Key: ...

{
  "paymentMethod": "CARD",
  "cardLast4": "0002",
  "cardBrand": "VISA",
  "simulation": { "outcome": "fail", "failureCode": "CARD_DECLINED" }
}`;
  return (
    <Section id="testing" title="Testing">
      <p>
        In test mode, <code>process-payment</code> accepts an optional{" "}
        <code>simulation</code> object to force a specific outcome —
        deterministic, no waiting on random gateway behavior.
      </p>
      <CodeBlock code={forceFail} lang="http" filename="Force a decline" />
      <Table
        head={["simulation.outcome", "Behavior"]}
        rows={[
          ['"success"', "Always succeeds, regardless of risk score"],
          [
            '"fail"',
            "Always fails with the given failureCode (defaults to GATEWAY_ERROR)",
          ],
          ["omitted", "Random outcome, weighted by the payment's risk score"],
        ]}
      />
      <Callout type="warn">
        <code>simulation</code> is rejected outright in live mode — it's a
        test-only escape hatch, not a feature flag you can leave on.
      </Callout>
    </Section>
  );
}

function GoingLiveSection() {
  return (
    <Section id="going-live" title="Going Live" eyebrow="Launch checklist">
      <p>An account moves through three modes:</p>
      <Table
        head={["Mode", "What it means"]}
        rows={[
          ["Test", "Default. Test keys and simulated payments only."],
          [
            "Live",
            "KYC-verified. Live keys work, real rails process payments.",
          ],
          ["Suspended", "All keys blocked, regardless of environment."],
        ]}
      />
      <p>Before switching over:</p>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Complete KYC verification for the merchant account.</li>
        <li>Generate a live key — this is only possible once verified.</li>
        <li>
          Point requests at <code>/v1/live/...</code> using the live key; the
          environment is enforced from the key itself, so there's no separate
          "go live" switch to flip.
        </li>
        <li>
          Reconfigure and re-verify your webhook URL for the live environment —
          test and live webhook secrets are separate.
        </li>
        <li>
          Remove any <code>simulation</code> parameters from your integration;
          they're rejected in live mode.
        </li>
      </ul>
      <Callout>
        Early in ramp-up, some accounts operate under a limited-rails mode with
        tighter per-transaction limits while trust builds up — if a live payment
        is rejected for exceeding a limit you didn't set, that's why.
      </Callout>
    </Section>
  );
}

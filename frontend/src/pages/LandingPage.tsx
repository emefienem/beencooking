import { useState, useEffect } from "react";
import {
  Shield,
  Zap,
  Globe,
  Code,
  Check,
  Menu,
  X,
  Sparkles,
  Lock,
  ArrowRight,
  ArrowUpRight,
  Activity,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  ShieldCheck,
  Twitter,
  Linkedin,
  Github,
} from "lucide-react";
import axios from "axios";
import { AnimatePresence, motion, type Variants } from "motion/react";

const fadeUpTransition = {
  duration: 0.6,
  ease: [0.22, 1, 0.36, 1] as const,
};

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: {
    opacity: 1,
    y: 0,
    transition: fadeUpTransition,
  },
};

const staggerContainer: Variants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.1, delayChildren: 0.05 },
  },
};

const staggerItem: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
  },
};
const heroEvents = [
  {
    t: "14:32:01",
    type: "INTENT_CREATED",
    detail: "€128.00 · card",
    tone: "neutral",
  },
  {
    t: "14:32:01",
    type: "RISK_COMPLETED",
    detail: "score 12 · LOW",
    tone: "success",
  },
  {
    t: "14:32:02",
    type: "PROVIDER_RESPONSE",
    detail: "stripe · succeeded",
    tone: "success",
  },
  {
    t: "14:32:02",
    type: "PAYMENT_SUCCEEDED",
    detail: "net €124.29",
    tone: "success",
  },
  {
    t: "14:32:03",
    type: "MERCHANT_WEBHOOK_DELIVERED",
    detail: "200 OK",
    tone: "success",
  },
];

const toneDot: Record<string, string> = {
  neutral: "bg-slate-400",
  success: "bg-emerald-500",
};

const processSteps = [
  {
    n: "01",
    title: "Connect",
    body: "Point your checkout at EBINUM. One API, test and live keys from day one — no separate sandbox product to migrate off later.",
  },
  {
    n: "02",
    title: "Every event is captured",
    body: "Risk scoring, provider requests, webhook deliveries — recorded in order as they happen, not reconstructed from logs after the fact.",
  },
  {
    n: "03",
    title: "Investigate, don't guess",
    body: "See exactly why a payment succeeded or failed, down to the provider's own decline code — before a customer has to ask.",
  },
];

const features = [
  {
    tag: "ROUTING",
    icon: Zap,
    title: "Remove friction",
    desc: "Intelligent routing reduces failures and drop-offs at checkout.",
  },
  {
    tag: "RISK",
    icon: Shield,
    title: "Reduce risk",
    desc: "Real-time signals catch fraud before it becomes a chargeback.",
  },
  {
    tag: "GLOBAL",
    icon: Globe,
    title: "Global-ready",
    desc: "Designed in Europe, built to extend into emerging markets.",
  },
  {
    tag: "API",
    icon: Code,
    title: "Developer-first",
    desc: "Clean APIs, predictable behavior, no undocumented black boxes.",
  },
  {
    tag: "AUDIT",
    icon: Check,
    title: "Transparent decisions",
    desc: "Every transaction is explainable and auditable, end to end.",
  },
  {
    tag: "ROADMAP",
    icon: Sparkles,
    title: "Future-ready",
    desc: "Payments now. Automation and intelligence layer on next.",
  },
];

const providerOptions = [
  "Stripe",
  "Adyen",
  "Checkout.com",
  "PayPal",
  "Braintree",
  "Mollie",
  "Other",
];

const mockTransactions = [
  {
    id: "3fae35ce…",
    amount: "3.000,00 €",
    status: "SUCCEEDED" as const,
    method: "CARD",
    risk: 37,
    fastTracked: false,
  },
  {
    id: "702c5c39…",
    amount: "1.000,00 €",
    status: "SUCCEEDED" as const,
    method: "CARD",
    risk: 28,
    fastTracked: true,
  },
  {
    id: "18c4c7b5…",
    amount: "500,00 €",
    status: "FAILED" as const,
    method: "CARD",
    risk: 28,
    fastTracked: true,
  },
  {
    id: "d3554002…",
    amount: "100,00 €",
    status: "SUCCEEDED" as const,
    method: "CARD",
    risk: 20,
    fastTracked: true,
  },
];

const mockSignals = [
  {
    label: "ELEVATED AMOUNT",
    detail: "Transaction amount €3000.00 is elevated",
    severity: "high" as const,
    score: 75,
  },
  {
    label: "NEW DEVICE FOR ACTOR",
    detail: "Device not seen before for this user",
    severity: "high" as const,
    score: 50,
  },
  {
    label: "NO COMPLETED PAYMENTS",
    detail: "User has no completed payments",
    severity: "medium" as const,
    score: 35,
  },
  {
    label: "CLEAN IP",
    detail: "IP address appears clean, no history",
    severity: "low" as const,
    score: 30,
  },
  {
    label: "NORMAL VELOCITY",
    detail: "Payment frequency is within normal range",
    severity: "low" as const,
    score: 15,
  },
];

const mockRiskStats = [
  {
    label: "Average risk score",
    value: "35",
    suffix: "/ 100",
    icon: TrendingUp,
    tone: "neutral" as const,
  },
  {
    label: "Low risk",
    value: "10",
    suffix: "50%",
    icon: CheckCircle2,
    tone: "success" as const,
  },
  {
    label: "High risk",
    value: "1",
    suffix: "flagged for review",
    icon: AlertTriangle,
    tone: "warning" as const,
  },
  {
    label: "Blocked",
    value: "0",
    suffix: "fraud prevented",
    icon: ShieldCheck,
    tone: "danger" as const,
  },
];

const severityStyle: Record<string, { badge: string; row: string; icon: any }> =
  {
    high: {
      badge: "bg-[#FDECEA] text-[#B3261E]",
      row: "border-[#F6D9D6] bg-[#FEF6F5]",
      icon: AlertTriangle,
    },
    medium: {
      badge: "bg-[#FEF3E2] text-[#8A5A00]",
      row: "border-[#F5E4BE] bg-[#FFFBF2]",
      icon: AlertTriangle,
    },
    low: {
      badge: "bg-[#E7F6EC] text-[#1E7A3D]",
      row: "border-[#CFEBD9] bg-[#F5FBF7]",
      icon: CheckCircle2,
    },
  };

const statTone: Record<string, string> = {
  neutral: "bg-[#EEF0F8] text-[#0B1220]",
  success: "bg-[#E7F6EC] text-[#1E7A3D]",
  warning: "bg-[#FEF3E2] text-[#8A5A00]",
  danger: "bg-[#FDECEA] text-[#B3261E]",
};

function PreviewCardShell({
  title,
  badge,
  children,
}: {
  title: string;
  badge: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <div className="absolute -inset-1 bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 rounded-3xl opacity-10 blur-xl" />
      <div className="relative bg-white rounded-2xl border border-[#DFE3EE] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DFE3EE] bg-[#FAFBFD]">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#4B5265]" />
            <span className="font-['Space_Grotesk'] text-sm font-semibold">
              {title}
            </span>
          </div>
          <span className="font-['IBM_Plex_Mono'] text-[11px] text-[#4B5265] bg-[#EEF0F8] px-2 py-1 rounded">
            {badge}
          </span>
        </div>
        <div className="px-5 py-5">{children}</div>
      </div>
    </div>
  );
}

function TransactionsPreviewCard() {
  return (
    <PreviewCardShell title="Transaction history" badge="live view">
      <div className="space-y-2">
        {mockTransactions.map((tx) => (
          <div
            key={tx.id}
            className="flex items-center justify-between gap-3 py-2.5 border-b border-[#EEF0F8] last:border-0"
          >
            <div className="min-w-0 flex-1">
              <div className="font-['IBM_Plex_Mono'] text-xs text-[#0B1220]">
                {tx.id}
              </div>
              <div className="flex items-center gap-1.5 mt-1">
                {tx.status === "SUCCEEDED" ? (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#E7F6EC] text-[#1E7A3D]">
                    SUCCEEDED
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#FDECEA] text-[#B3261E]">
                    FAILED
                  </span>
                )}
                {tx.fastTracked && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#EEF0F8] text-[#4B5265]">
                    <Zap className="w-2.5 h-2.5" />
                    Fast-tracked
                  </span>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-['Space_Grotesk'] text-sm font-semibold text-[#0B1220]">
                {tx.amount}
              </div>
              <div className="font-['IBM_Plex_Mono'] text-[10px] text-[#9AA1B4] mt-0.5">
                risk {tx.risk}
              </div>
            </div>
          </div>
        ))}
      </div>
    </PreviewCardShell>
  );
}

function IntelligencePreviewCard() {
  return (
    <PreviewCardShell title="Transaction intelligence" badge="score 37/100">
      <div className="rounded-xl bg-[#FFFBF2] border border-[#F5E4BE] p-4 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#8A5A00]" />
            <span className="font-['Space_Grotesk'] text-sm font-semibold text-[#8A5A00]">
              Risk level: medium
            </span>
          </div>
          <span className="font-['IBM_Plex_Mono'] text-lg font-bold text-[#0B1220]">
            37
          </span>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-[#EEF0F8] overflow-hidden">
          <div
            className="h-full rounded-full bg-linear-to-r from-amber-400 to-amber-500"
            style={{ width: "37%" }}
          />
        </div>
      </div>

      <div className="space-y-2">
        {mockSignals.slice(0, 3).map((s) => {
          const style = severityStyle[s.severity];
          const Icon = style.icon;
          return (
            <div
              key={s.label}
              className={`rounded-lg border px-3 py-2.5 ${style.row}`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5" />
                  <span className="font-['Space_Grotesk'] text-xs font-semibold text-[#0B1220]">
                    {s.label}
                  </span>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${style.badge}`}
                >
                  {s.score}
                </span>
              </div>
              <p className="text-[11px] text-[#4B5265] mt-1">{s.detail}</p>
            </div>
          );
        })}
      </div>
    </PreviewCardShell>
  );
}

function RiskIntelligencePreviewCard() {
  return (
    <PreviewCardShell title="Risk intelligence" badge="30d">
      <div className="grid grid-cols-2 gap-3 mb-4">
        {mockRiskStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-xl border border-[#EEF0F8] p-3"
            >
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center mb-2 ${statTone[stat.tone]}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </div>
              <div className="font-['Space_Grotesk'] text-lg font-bold text-[#0B1220] leading-none">
                {stat.value}
              </div>
              <div className="text-[10px] text-[#9AA1B4] mt-1">
                {stat.suffix}
              </div>
              <div className="text-[11px] text-[#4B5265] mt-0.5">
                {stat.label}
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-lg bg-[#FDECEA] border border-[#F6D9D6] px-4 py-3">
        <div className="font-['Space_Grotesk'] text-sm font-bold text-[#B3261E]">
          €0 fraud prevented
        </div>
        <div className="text-[11px] text-[#B3261E]/80 mt-0.5">
          0 high-risk transactions blocked
        </div>
      </div>
    </PreviewCardShell>
  );
}

const LandingPage = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const [formData, setFormData] = useState({
    email: "",
    companyName: "",
    role: "",
    industry: "",
    country: "",
    currentPaymentProvider: "",
    biggestPaymentChallenge: "",
    monthlyPaymentVolume: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    type: "success" | "error" | null;
    message: string;
  }>({ type: null, message: "" });

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const MERCHANT_URL = import.meta.env.VITE_MERCHANT_URL;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus({ type: null, message: "" });

    try {
      const response = await axios.post(
        `${MERCHANT_URL}/v1/early-access`,
        formData,
        { headers: { "Content-Type": "application/json" } },
      );

      setSubmitStatus({ type: "success", message: response.data.message });
      setFormData({
        email: "",
        companyName: "",
        role: "",
        industry: "",
        country: "",
        currentPaymentProvider: "",
        biggestPaymentChallenge: "",
        monthlyPaymentVolume: "",
        message: "",
      });
    } catch (error: any) {
      setSubmitStatus({
        type: "error",
        message:
          error.response?.data?.error ||
          "Something went wrong. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isMerchant = formData.role === "Merchant";
  const isFounder = formData.role === "Founder";
  const isBusinessUser = isMerchant || isFounder;

  return (
    <div className="min-h-screen bg-[#F6F7FB] text-[#0B1220] font-['Manrope']">
      {/* Fonts — move to index.html <head> for production, kept inline here
          for drop-in convenience */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Manrope:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');
      `}</style>

      {/* NAV */}
      <motion.nav
        initial={{ y: -80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className={`fixed top-0 w-full z-50 transition-all duration-300 border-b ${
          scrolled
            ? "bg-[#F6F7FB]/90 backdrop-blur-xl border-[#DFE3EE]"
            : "bg-transparent border-transparent"
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center">
            <img src="/logo.png" alt="EBINUM" className="h-18 md:h-16 w-20" />
          </div>

          <div className="hidden md:flex items-center space-x-8">
            <a
              href="/docs"
              className="text-sm text-[#4B5265] hover:text-[#0B1220] transition-colors"
            >
              Docs
            </a>
            <a
              href="#features"
              className="text-sm text-[#4B5265] hover:text-[#0B1220] transition-colors"
            >
              Features
            </a>
            <a
              href="#preview"
              className="text-sm text-[#4B5265] hover:text-[#0B1220] transition-colors"
            >
              Preview
            </a>
            <a
              href="#early-access"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#0B1220] text-white rounded-full text-sm font-semibold hover:bg-[#1A2340] transition-colors"
            >
              Get early access
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <button
            className="md:hidden p-2"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X /> : <Menu />}
          </button>
        </div>
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="md:hidden bg-[#F6F7FB]/95 backdrop-blur-xl border-t border-[#DFE3EE] overflow-hidden"
            >
              <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col gap-4">
                <a
                  href="/docs"
                  className="text-[#4B5265]"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Docs
                </a>
                <a
                  href="#features"
                  className="text-[#4B5265]"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Features
                </a>
                <a
                  href="#preview"
                  className="text-[#4B5265]"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Preview
                </a>
                <a
                  href="#early-access"
                  className="inline-flex justify-center px-6 py-3 bg-[#0B1220] text-white rounded-full font-semibold"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Get early access
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.nav>

      {/* HERO */}
      <section className="pt-40 pb-28 px-6">
        <motion.div
          initial="hidden"
          animate="show"
          variants={staggerContainer}
          className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-16 items-center"
        >
          {/* Left: thesis */}
          <motion.div variants={staggerItem}>
            <motion.div
              variants={staggerItem}
              className="inline-flex items-center gap-2 bg-white text-[#4B5265] px-4 py-2 rounded-full mb-8 border border-[#DFE3EE] text-sm"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Invite-only · building in Europe</span>
            </motion.div>

            <motion.h1
              variants={staggerItem}
              className="font-['Space_Grotesk'] text-5xl md:text-6xl font-semibold leading-[1.05] mb-7 tracking-tight"
            >
              Payments that
              <br />
              explain themselves
            </motion.h1>

            <motion.p
              variants={staggerItem}
              className="text-lg text-[#4B5265] mb-10 max-w-lg leading-relaxed"
            >
              EBINUM is payment infrastructure for Europe's most complex
              checkout environments — built so every transaction can be
              understood, not just processed.
            </motion.p>

            <motion.div
              variants={staggerItem}
              className="flex flex-wrap items-center gap-4"
            >
              <button
                onClick={() =>
                  document
                    .getElementById("early-access")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
                className="inline-flex items-center gap-2 px-7 py-3.5 bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 text-white rounded-full font-semibold hover:opacity-90 transition-opacity"
              >
                Request early access
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#preview"
                className="inline-flex items-center gap-1.5 px-5 py-3.5 text-sm font-medium text-[#0B1220] hover:text-[#4B5265] transition-colors"
              >
                See the product
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </motion.div>
          </motion.div>

          {/* Right: signature card */}
          <motion.div
            variants={{
              hidden: { opacity: 0, x: 40 },
              show: {
                opacity: 1,
                x: 0,
                transition: {
                  duration: 0.7,
                  ease: [0.22, 1, 0.36, 1],
                  delay: 0.2,
                },
              },
            }}
            className="relative"
          >
            <div className="absolute -inset-1 bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 rounded-3xl opacity-20 blur-xl" />
            <div className="relative bg-white rounded-2xl border border-[#DFE3EE] shadow-xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#DFE3EE] bg-[#FAFBFD]">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#4B5265]" />
                  <span className="font-['Space_Grotesk'] text-sm font-semibold">
                    Payment event timeline
                  </span>
                </div>
                <span className="font-['IBM_Plex_Mono'] text-[11px] text-[#4B5265] bg-[#EEF0F8] px-2 py-1 rounded">
                  txn_8f21c4
                </span>
              </div>

              <div className="px-5 py-5 space-y-4">
                {heroEvents.map((ev, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.4,
                      delay: 0.6 + i * 0.15,
                      ease: "easeOut",
                    }}
                    className="flex items-start gap-3"
                  >
                    <div className="flex flex-col items-center pt-1">
                      <span
                        className={`w-2 h-2 rounded-full ${toneDot[ev.tone]}`}
                      />
                      {i < heroEvents.length - 1 && (
                        <span
                          className="w-px flex-1 bg-[#E4E7F0] mt-1"
                          style={{ minHeight: 18 }}
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-['IBM_Plex_Mono'] text-xs font-medium text-[#0B1220]">
                          {ev.type}
                        </span>
                        <span className="font-['IBM_Plex_Mono'] text-[11px] text-[#9AA1B4] shrink-0">
                          {ev.t}
                        </span>
                      </div>
                      <div className="text-xs text-[#4B5265] mt-0.5">
                        {ev.detail}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-24 px-6 bg-white border-y border-[#DFE3EE]">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={fadeUp}
            className="max-w-xl mb-16"
          >
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold mb-4 tracking-tight">
              How it works
            </h2>
            <p className="text-[#4B5265] leading-relaxed">
              No black box. Every step in a payment's life is a record you can
              read, not a status you have to trust.
            </p>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={staggerContainer}
            className="grid md:grid-cols-3 gap-10"
          >
            {processSteps.map((step) => (
              <motion.div key={step.n} variants={staggerItem}>
                <div className="font-['IBM_Plex_Mono'] text-sm text-[#9AA1B4] mb-3">
                  {step.n}
                </div>
                <h3 className="font-['Space_Grotesk'] text-lg font-semibold mb-2">
                  {step.title}
                </h3>
                <p className="text-sm text-[#4B5265] leading-relaxed">
                  {step.body}
                </p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* PRODUCT PREVIEW */}
      <section id="preview" className="py-28 px-6">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={fadeUp}
            className="max-w-xl mb-16"
          >
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold mb-4 tracking-tight">
              See EBINUM in action
            </h2>
            <p className="text-[#4B5265] leading-relaxed">
              A live look at how every payment is tracked, scored, and explained
              — the same views you'll get access to.
            </p>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={staggerContainer}
            className="grid md:grid-cols-3 gap-8"
          >
            <motion.div variants={staggerItem}>
              <TransactionsPreviewCard />
              <div className="mt-4 px-1">
                <h3 className="font-['Space_Grotesk'] font-semibold text-[#0B1220]">
                  Transaction view
                </h3>
                <p className="text-sm text-[#4B5265] mt-1">
                  Every payment your business has ever taken, searchable and
                  filterable.
                </p>
              </div>
            </motion.div>

            <motion.div variants={staggerItem}>
              <IntelligencePreviewCard />
              <div className="mt-4 px-1">
                <h3 className="font-['Space_Grotesk'] font-semibold text-[#0B1220]">
                  Transaction intelligence
                </h3>
                <p className="text-sm text-[#4B5265] mt-1">
                  Click into any payment and see the full story — scored,
                  authorized, settled.
                </p>
              </div>
            </motion.div>

            <motion.div variants={staggerItem}>
              <RiskIntelligencePreviewCard />
              <div className="mt-4 px-1">
                <h3 className="font-['Space_Grotesk'] font-semibold text-[#0B1220]">
                  Risk intelligence
                </h3>
                <p className="text-sm text-[#4B5265] mt-1">
                  Risk scoring built into the payment flow, not bolted on as an
                  afterthought.
                </p>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* FEATURES */}
      <section
        id="features"
        className="py-28 px-6 bg-white border-y border-[#DFE3EE]"
      >
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={fadeUp}
            className="max-w-xl mb-16"
          >
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold mb-4 tracking-tight">
              Why EBINUM
            </h2>
            <p className="text-[#4B5265] leading-relaxed">
              Built for regulated, high-performance payment systems — starting
              in Europe, built to expand.
            </p>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={staggerContainer}
            className="grid md:grid-cols-2 lg:grid-cols-3 gap-px bg-[#DFE3EE] rounded-2xl overflow-hidden border border-[#DFE3EE]"
          >
            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <motion.div
                  key={i}
                  variants={staggerItem}
                  whileHover={{ backgroundColor: "#FAFBFD" }}
                  className="bg-white p-8"
                >
                  <div className="flex items-center justify-between mb-5">
                    <div className="w-10 h-10 rounded-xl bg-[#EEF0F8] flex items-center justify-center">
                      <Icon className="w-4.5 h-4.5 text-[#0B1220]" />
                    </div>
                    <span className="font-['IBM_Plex_Mono'] text-[10px] text-[#9AA1B4] tracking-wide">
                      [{f.tag}]
                    </span>
                  </div>
                  <h3 className="font-['Space_Grotesk'] font-semibold mb-1.5">
                    {f.title}
                  </h3>
                  <p className="text-sm text-[#4B5265] leading-relaxed">
                    {f.desc}
                  </p>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* EARLY ACCESS */}
      <section id="early-access" className="py-28 px-6">
        <div className="max-w-2xl mx-auto">
          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={fadeUp}
            className="text-center mb-12"
          >
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold mb-4 tracking-tight">
              Request early access
            </h2>
            <p className="text-[#4B5265]">
              Join the private waitlist and help shape EBINUM before public
              launch.
            </p>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={{
              ...fadeUp,
              show: {
                ...fadeUp.show,
                transition: {
                  ...fadeUpTransition,
                  delay: 0.15,
                },
              },
            }}
            className="bg-white p-8 rounded-2xl border border-[#DFE3EE] space-y-4"
          >
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              placeholder="Email address"
              className="w-full px-5 py-3.5 border border-[#DFE3EE] rounded-xl focus:border-[#0B1220] focus:outline-none transition-colors"
              required
            />

            <select
              name="role"
              value={formData.role}
              onChange={handleInputChange}
              className="w-full px-5 py-3.5 border border-[#DFE3EE] rounded-xl bg-white"
              required
            >
              <option value="">I am a...</option>
              <option value="Merchant">Merchant</option>
              <option value="Founder">Founder</option>
              <option value="Developer">Developer/Engineer</option>
              <option value="Individual">Individual / Other</option>
            </select>

            {isBusinessUser && (
              <>
                <input
                  type="text"
                  name="companyName"
                  value={formData.companyName}
                  onChange={handleInputChange}
                  placeholder="Company name"
                  className="w-full px-5 py-3.5 border border-[#DFE3EE] rounded-xl"
                  required
                />

                <select
                  name="industry"
                  value={formData.industry}
                  onChange={handleInputChange}
                  className="w-full px-5 py-3.5 border border-[#DFE3EE] rounded-xl bg-white"
                  required
                >
                  <option value="">Industry</option>
                  <option>E-commerce</option>
                  <option>Marketplace</option>
                  <option>SaaS</option>
                  <option>Fintech</option>
                  <option>Travel</option>
                  <option>Gaming</option>
                  <option>Subscription Business</option>
                  <option>Retail</option>
                  <option>Digital Services</option>
                  <option>Other</option>
                </select>

                <select
                  name="monthlyPaymentVolume"
                  value={formData.monthlyPaymentVolume}
                  onChange={handleInputChange}
                  className="w-full px-5 py-3.5 border border-[#DFE3EE] rounded-xl bg-white"
                >
                  <option value="">Monthly payment volume (optional)</option>
                  <option>&lt;$10k</option>
                  <option>$10k-50k</option>
                  <option>$50k-250k</option>
                  <option>$250k-1M</option>
                  <option>&gt;$1M</option>
                </select>
              </>
            )}

            <select
              name="country"
              value={formData.country}
              onChange={handleInputChange}
              className="w-full px-5 py-3.5 border border-[#DFE3EE] rounded-xl bg-white"
              required
            >
              <option value="">Select your country</option>
              <option value="DE">🇩🇪 Germany</option>
              <option value="FR">🇫🇷 France</option>
              <option value="IT">🇮🇹 Italy</option>
              <option value="ES">🇪🇸 Spain</option>
              <option value="NL">🇳🇱 Netherlands</option>
              <option value="BE">🇧🇪 Belgium</option>
              <option value="AT">🇦🇹 Austria</option>
              <option value="IE">🇮🇪 Ireland</option>
              <option value="PT">🇵🇹 Portugal</option>
              <option value="other">Other</option>
            </select>

            {isMerchant && (
              <select
                name="currentPaymentProvider"
                value={formData.currentPaymentProvider}
                onChange={handleInputChange}
                className="w-full px-5 py-3.5 border border-[#DFE3EE] rounded-xl bg-white"
              >
                <option value="">Current payment provider (optional)</option>
                {providerOptions.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            )}

            <textarea
              name="biggestPaymentChallenge"
              value={formData.biggestPaymentChallenge}
              onChange={handleInputChange}
              rows={3}
              placeholder={
                isBusinessUser
                  ? "What's your biggest payment challenge today?"
                  : "What interests you most about payment infrastructure?"
              }
              className="w-full px-5 py-3.5 border border-[#DFE3EE] rounded-xl resize-none"
              required
            />

            <textarea
              name="message"
              value={formData.message}
              onChange={handleInputChange}
              placeholder="Tell us about your payment needs (optional)"
              rows={3}
              className="w-full px-5 py-3.5 border border-[#DFE3EE] rounded-xl resize-none"
            />

            {submitStatus.type && (
              <div
                className={`p-4 rounded-xl text-sm ${
                  submitStatus.type === "success"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-red-50 text-red-700 border border-red-200"
                }`}
              >
                {submitStatus.message}
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className={`w-full py-3.5 bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 text-white rounded-xl font-semibold transition-opacity ${
                isSubmitting
                  ? "opacity-50 cursor-not-allowed"
                  : "hover:opacity-90 cursor-pointer"
              }`}
            >
              {isSubmitting ? "Submitting..." : "Join the early access list"}
            </button>
          </motion.div>

          <p className="mt-6 text-sm text-[#9AA1B4] text-center">
            No spam. We respect your privacy. Early access is invite-only.
          </p>
        </div>
      </section>

      {/* FOOTER */}
      <motion.footer
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true, margin: "-50px" }}
        transition={{ duration: 0.6 }}
        className="bg-[#0B1220] text-[#9AA1B4]"
      >
        <div className="max-w-7xl mx-auto px-6 py-16">
          <div className="grid md:grid-cols-[1.5fr_1fr_1fr_1fr] gap-12 mb-12">
            <div>
              <div className="text-white font-['Space_Grotesk'] font-semibold text-lg mb-3 text-start">
                EBINUM Payments
              </div>
              <p className="text-sm leading-relaxed max-w-xs text-start">
                Payment infrastructure built so every transaction can be
                understood, not just processed. Starting in Europe.
              </p>
              <div className="flex items-center gap-3 mt-6">
                <a
                  href="#"
                  aria-label="X (Twitter)"
                  className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors"
                >
                  <Twitter className="w-4 h-4" />
                </a>
                <a
                  href="#"
                  aria-label="LinkedIn"
                  className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors"
                >
                  <Linkedin className="w-4 h-4" />
                </a>
                <a
                  href="#"
                  aria-label="GitHub"
                  className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors"
                >
                  <Github className="w-4 h-4" />
                </a>
              </div>
            </div>

            <div>
              <h4 className="font-['Space_Grotesk'] text-sm font-semibold text-white mb-4">
                Product
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <a
                    href="#features"
                    className="hover:text-white transition-colors"
                  >
                    Features
                  </a>
                </li>
                <li>
                  <a
                    href="#preview"
                    className="hover:text-white transition-colors"
                  >
                    Preview
                  </a>
                </li>
                <li>
                  <a
                    href="/docs"
                    className="hover:text-white transition-colors"
                  >
                    Documentation
                  </a>
                </li>
                <li>
                  <a
                    href="#early-access"
                    className="hover:text-white transition-colors"
                  >
                    Early access
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-['Space_Grotesk'] text-sm font-semibold text-white mb-4">
                Company
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <a
                    href="/about"
                    className="hover:text-white transition-colors"
                  >
                    About
                  </a>
                </li>
                <li>
                  <a
                    href="/support"
                    className="hover:text-white transition-colors"
                  >
                    Support
                  </a>
                </li>
                <li>
                  <a
                    href="mailto:hello@ebinumpay.com"
                    className="hover:text-white transition-colors"
                  >
                    Contact
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-['Space_Grotesk'] text-sm font-semibold text-white mb-4">
                Legal
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <a
                    href="/privacy"
                    className="hover:text-white transition-colors"
                  >
                    Privacy policy
                  </a>
                </li>
                <li>
                  <a
                    href="/terms"
                    className="hover:text-white transition-colors"
                  >
                    Terms of service
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs">
              © {new Date().getFullYear()} EBINUM Payments. Built for the next
              generation of payment infrastructure.
            </p>
            <p className="text-xs font-['IBM_Plex_Mono']">
              Invite-only · building in Europe
            </p>
          </div>
        </div>
      </motion.footer>
    </div>
  );
};

export default LandingPage;

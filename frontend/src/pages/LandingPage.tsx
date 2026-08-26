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
import {
  AnimatePresence,
  motion,
  useScroll,
  useSpring,
  // useTransform,
  type Variants,
} from "motion/react";
import { PaymentFlowDiagram } from "@/components/landing/PaymentFlowDiagram";
import { DashboardTour } from "@/components/landing/DashboardTour";
import { HeroCard } from "@/components/landing/HeroCard";
import { ScrollShrinkContainer } from "@/components/landing/ScrollShrinkContainer";
import { HeroVideoBackground } from "@/components/landing/HeroVideoBackground";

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

// const heroEvents = [
//   {
//     t: "14:32:01",
//     type: "INTENT_CREATED",
//     detail: "€128.00 · card",
//     tone: "neutral",
//   },
//   {
//     t: "14:32:01",
//     type: "RISK_COMPLETED",
//     detail: "score 12 · LOW",
//     tone: "success",
//   },
//   {
//     t: "14:32:02",
//     type: "PROVIDER_RESPONSE",
//     detail: "stripe · succeeded",
//     tone: "success",
//   },
//   {
//     t: "14:32:02",
//     type: "PAYMENT_SUCCEEDED",
//     detail: "net €124.29",
//     tone: "success",
//   },
//   {
//     t: "14:32:03",
//     type: "MERCHANT_WEBHOOK_DELIVERED",
//     detail: "200 OK",
//     tone: "success",
//   },
// ];

// const toneDot: Record<string, string> = {
//   neutral: "bg-slate-400",
//   success: "bg-emerald-500",
// };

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

function GradientMesh() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div
        className="absolute -top-32 -left-40 h-130 w-130 rounded-full opacity-[0.18] blur-[110px]"
        style={{
          background: "radial-gradient(circle, #2563eb 0%, transparent 70%)",
        }}
        animate={{
          x: [0, 60, -20, 0],
          y: [0, 40, -30, 0],
        }}
        transition={{
          duration: 22,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />
      <motion.div
        className="absolute top-10 -right-40 h-120 w-120 rounded-full opacity-[0.15] blur-[110px]"
        style={{
          background: "radial-gradient(circle, #9333ea 0%, transparent 70%)",
        }}
        animate={{
          x: [0, -50, 30, 0],
          y: [0, 50, -20, 0],
        }}
        transition={{
          duration: 26,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />
      <motion.div
        className="absolute -bottom-50 left-1/3 h-100 w-100 rounded-full opacity-[0.12] blur-[100px]"
        style={{
          background: "radial-gradient(circle, #db2777 0%, transparent 70%)",
        }}
        animate={{
          x: [0, 40, -40, 0],
          y: [0, -30, 20, 0],
        }}
        transition={{
          duration: 24,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />
      {/* faint grid to give the mesh something to sit on top of */}
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(#DFE3EE 1px, transparent 1px), linear-gradient(90deg, #DFE3EE 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage:
            "radial-gradient(ellipse 60% 50% at 50% 0%, black 40%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 60% 50% at 50% 0%, black 40%, transparent 100%)",
        }}
      />
    </div>
  );
}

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
          <motion.div
            className="h-full rounded-full bg-linear-to-r from-amber-400 to-amber-500"
            initial={{ width: 0 }}
            whileInView={{ width: "37%" }}
            viewport={{ once: true }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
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

  const { scrollYProgress } = useScroll();
  const progressWidth = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 24,
    restDelta: 0.001,
  });

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div className="min-h-screen bg-[#F6F7FB] text-[#0B1220] font-['Manrope']">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Manrope:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');
      `}</style>

      {/* Scroll progress bar */}
      <motion.div
        className="fixed top-0 left-0 right-0 h-0.5 origin-left z-60 bg-linear-to-r from-blue-300 via-secondary to-primary"
        style={{ scaleX: progressWidth }}
      />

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
            <img
              src="/ebinum-favicon.svg"
              alt="EBINUM"
              className="h-14 md:h-16 w-auto"
            />
          </div>

          <div className="hidden md:flex items-center space-x-8">
            {[
              { href: "/docs", label: "Docs" },
              { href: "#features", label: "Features" },
              { href: "#preview", label: "Preview" },
            ].map((link) => (
              <a
                key={link.label}
                href={link.href}
                className={`relative text-sm transition-colors group ${
                  scrolled
                    ? "text-[#4B5265] hover:text-[#0B1220]"
                    : "text-white/85 hover:text-white"
                }`}
              >
                {link.label}
                <span
                  className={`absolute left-0 -bottom-1 h-px w-0 transition-all duration-300 group-hover:w-full ${
                    scrolled ? "bg-[#0B1220]" : "bg-white"
                  }`}
                />
              </a>
            ))}
            <motion.a
              href="/early-access"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: "spring", stiffness: 400, damping: 17 }}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#0B1220] text-white rounded-full text-sm font-semibold hover:bg-[#1A2340] transition-colors"
            >
              Get early access
              <ArrowRight className="w-3.5 h-3.5" />
            </motion.a>
          </div>

          <button
            className={`md:hidden p-2 ${
              scrolled ? "text-[#0B1220]" : "text-white"
            }`}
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
                  href="/early-access"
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
      <ScrollShrinkContainer scrollRoomVh={55} minScale={0.92} maxRadius={32}>
        <HeroVideoBackground
          sources={[
            {
              src: "https://res.cloudinary.com/dae0yevj1/video/upload/v1787750761/16542392_1080_1920_25fps_zlhjxz.mp4",
            },
          ]}
        />

        <div className="relative z-10 min-h-screen w-full flex items-start lg:items-center px-5 sm:px-6 pt-28 pb-16 lg:pt-16 lg:pb-0">
          <motion.div
            initial="hidden"
            animate="show"
            variants={staggerContainer}
            className="max-w-7xl mx-auto w-full grid lg:grid-cols-2 gap-10 lg:gap-16 items-start lg:items-center"
          >
            {/* Left: thesis */}
            <motion.div variants={staggerItem}>
              <motion.div
                variants={staggerItem}
                className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md text-white/90 px-4 py-2 rounded-full mb-8 border border-white/15 text-sm"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Invite-only · building in Europe</span>
              </motion.div>

              <motion.h1
                variants={staggerItem}
                className="font-['Space_Grotesk'] text-[2.7rem] sm:text-5xl md:text-6xl xl:text-7xl font-semibold leading-[1.03] mb-6 sm:mb-7 tracking-tight text-white"
              >
                Payments that
                <br />
                <motion.span
                  className="inline-block bg-clip-text text-transparent bg-linear-to-r from-blue-300 via-secondary to-primary"
                  style={{ backgroundSize: "200% 100%" }}
                  animate={{
                    backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"],
                  }}
                  transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
                >
                  explain themselves
                </motion.span>
              </motion.h1>

              <motion.p
                variants={staggerItem}
                className="text-base sm:text-lg text-white/75 mb-8 sm:mb-10 max-w-lg leading-relaxed"
              >
                EBINUM is payment infrastructure for Europe's most complex
                checkout environments, built so every transaction can be
                understood, not just processed.
              </motion.p>

              <motion.div
                variants={staggerItem}
                className="flex flex-wrap items-center gap-4"
              >
                <motion.a
                  href="/early-access"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 400, damping: 17 }}
                  className="group relative inline-flex items-center gap-2 px-7 py-3.5 bg-linear-to-r from-blue-300 via-secondary to-primary text-white rounded-full font-semibold overflow-hidden"
                >
                  <motion.span
                    className="absolute inset-0 bg-white/20"
                    initial={{ x: "-100%" }}
                    whileHover={{ x: "100%" }}
                    transition={{ duration: 0.6, ease: "easeInOut" }}
                  />
                  <span className="relative">Request early access</span>
                  <ArrowRight className="relative w-4 h-4 transition-transform group-hover:translate-x-1" />
                </motion.a>
                <a
                  href="#preview"
                  className="inline-flex items-center gap-1.5 px-5 py-3.5 text-sm font-medium text-white/90 hover:text-white transition-colors"
                >
                  See the product
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </motion.div>
            </motion.div>

            {/* Right: interactive signature card */}
            <motion.div
              variants={{
                hidden: { opacity: 0 },
                show: { opacity: 1, transition: { delay: 0.1 } },
              }}
              className="relative flex justify-center lg:justify-end px-0 sm:px-8 mt-6 lg:mt-0 *:w-full *:max-w-90 sm:*:max-w-105 lg:*:max-w-none"
            >
              <HeroCard />
            </motion.div>
          </motion.div>
        </div>

        {/* scroll cue — pinned to the bottom of the full-screen hero itself */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.8, duration: 0.6 }}
          className="absolute bottom-8 inset-x-0 hidden md:flex justify-center z-10"
        >
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
            className="flex flex-col items-center gap-2 text-white/60"
          >
            <span className="text-[11px] font-['IBM_Plex_Mono'] tracking-wide">
              SCROLL
            </span>
            <div className="w-5 h-8 rounded-full border border-white/25 flex items-start justify-center p-1.5">
              <motion.div
                animate={{ y: [0, 8, 0], opacity: [1, 0, 1] }}
                transition={{
                  duration: 1.8,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="w-1 h-1 rounded-full bg-white/60"
              />
            </div>
          </motion.div>
        </motion.div>
      </ScrollShrinkContainer>

      {/* PRODUCT TOUR */}
      <section className="py-24 px-6">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={fadeUp}
            className="max-w-xl mb-12"
          >
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold mb-4 tracking-tight">
              This is what you'll see
            </h2>
            <p className="text-[#4B5265] leading-relaxed">
              Not a mockup of a mockup, this is the actual dashboard shape,
              rendering live data the moment a payment happens.
            </p>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={fadeUp}
          >
            <DashboardTour />
          </motion.div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-24 px-6 bg-white border-y border-[#DFE3EE]">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={fadeUp}
            className="mt-16"
          >
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold mb-4 tracking-tight">
              How it works
            </h2>
            <p className="text-[#4B5265] leading-relaxed">
              No black box. Every step in a payment's life is a record you can
              read, not a status you have to trust.
            </p>
            <PaymentFlowDiagram />
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-100px" }}
            variants={staggerContainer}
            className="relative grid md:grid-cols-3 gap-10"
          >
            {/* connecting line, drawn on scroll */}
            <motion.div
              initial={{ scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
              className="hidden md:block absolute top-2.5 left-[8%] right-[8%] h-px bg-[#DFE3EE] origin-left"
            />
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
            <motion.div
              variants={staggerItem}
              whileHover={{ y: -6 }}
              transition={{ type: "spring", stiffness: 300, damping: 22 }}
            >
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

            <motion.div
              variants={staggerItem}
              whileHover={{ y: -6 }}
              transition={{ type: "spring", stiffness: 300, damping: 22 }}
            >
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

            <motion.div
              variants={staggerItem}
              whileHover={{ y: -6 }}
              transition={{ type: "spring", stiffness: 300, damping: 22 }}
            >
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
                  whileHover={{ backgroundColor: "#FAFBFD", y: -2 }}
                  transition={{ type: "spring", stiffness: 300, damping: 22 }}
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

      {/* CTA BANNER */}
      <section className="py-24 px-6">
        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-100px" }}
          variants={fadeUp}
          className="relative max-w-5xl mx-auto rounded-3xl overflow-hidden bg-[#0B1220] px-8 py-16 text-center"
        >
          <div className="pointer-events-none absolute inset-0 opacity-40">
            <GradientMesh />
          </div>
          <div className="relative">
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold text-white mb-4 tracking-tight">
              Ready to see it for yourself?
            </h2>
            <p className="text-[#9AA1B4] mb-8 max-w-md mx-auto leading-relaxed">
              Request early access and we'll reach out as spots open up for your
              industry.
            </p>
            <motion.a
              href="/early-access"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: "spring", stiffness: 400, damping: 17 }}
              className="inline-flex items-center gap-2 px-7 py-3.5 bg-white text-[#0B1220] rounded-full font-semibold hover:bg-[#F6F7FB] transition-colors"
            >
              Request early access
              <ArrowRight className="w-4 h-4" />
            </motion.a>
          </div>
        </motion.div>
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
                    href="/early-access"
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

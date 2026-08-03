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
} from "lucide-react";
import axios from "axios";
import transactionView from "@/assets/transactions.png";
import transactionIntelligence from "@/assets/transaction-intelli.png";
import riskIntelligence from "@/assets/risk-intelli.png";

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

const previews = [
  {
    title: "Transaction view",
    desc: "Every payment your business has ever taken, searchable and filterable.",
    img: transactionView,
  },
  {
    title: "Transaction intelligence",
    desc: "Click into any payment and see the full story — created, scored, authorized, settled.",
    img: transactionIntelligence,
  },
  {
    title: "Risk intelligence",
    desc: "Risk scoring built into the payment flow, not bolted on as an afterthought.",
    img: riskIntelligence,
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
      <nav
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

        {mobileMenuOpen && (
          <div className="md:hidden bg-[#F6F7FB]/95 backdrop-blur-xl border-t border-[#DFE3EE]">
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
          </div>
        )}
      </nav>

      {/* HERO */}
      <section className="pt-40 pb-28 px-6">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-16 items-center">
          {/* Left: thesis */}
          <div>
            <div className="inline-flex items-center gap-2 bg-white text-[#4B5265] px-4 py-2 rounded-full mb-8 border border-[#DFE3EE] text-sm">
              <Lock className="w-3.5 h-3.5" />
              <span>Invite-only · building in Europe</span>
            </div>

            <h1 className="font-['Space_Grotesk'] text-5xl md:text-6xl font-semibold leading-[1.05] mb-7 tracking-tight">
              Payments that
              <br />
              explain themselves
            </h1>

            <p className="text-lg text-[#4B5265] mb-10 max-w-lg leading-relaxed">
              EBINUM is payment infrastructure for Europe's most complex
              checkout environments — built so every transaction can be
              understood, not just processed.
            </p>

            <div className="flex flex-wrap items-center gap-4">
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
            </div>
          </div>

          {/* Right: signature — live-looking payment timeline card */}
          <div className="relative">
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
                  <div key={i} className="flex items-start gap-3">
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
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PROCESS — replaces the old unverified stats band with an honest,
          genuinely sequential explanation of how the product works */}
      <section className="py-24 px-6 bg-white border-y border-[#DFE3EE]">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-xl mb-16">
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold mb-4 tracking-tight">
              How it works
            </h2>
            <p className="text-[#4B5265] leading-relaxed">
              No black box. Every step in a payment's life is a record you can
              read, not a status you have to trust.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-10">
            {processSteps.map((step) => (
              <div key={step.n}>
                <div className="font-['IBM_Plex_Mono'] text-sm text-[#9AA1B4] mb-3">
                  {step.n}
                </div>
                <h3 className="font-['Space_Grotesk'] text-lg font-semibold mb-2">
                  {step.title}
                </h3>
                <p className="text-sm text-[#4B5265] leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PRODUCT PREVIEW */}
      <section id="preview" className="py-28 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-xl mb-16">
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold mb-4 tracking-tight">
              See EBINUM in action
            </h2>
            <p className="text-[#4B5265] leading-relaxed">
              Real screens from the product you'll get access to.
            </p>
          </div>

          <div className="space-y-8">
            {previews.map((p, i) => (
              <div
                key={i}
                className="bg-white rounded-2xl border border-[#DFE3EE] overflow-hidden"
              >
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#DFE3EE] bg-[#FAFBFD]">
                  <div>
                    <h3 className="font-['Space_Grotesk'] font-semibold text-[#0B1220]">
                      {p.title}
                    </h3>
                    <p className="text-sm text-[#4B5265] mt-0.5">{p.desc}</p>
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#E4E7F0]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#E4E7F0]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#E4E7F0]" />
                  </div>
                </div>
                <div className="p-4 bg-[#F0F2F8]">
                  <img
                    src={p.img}
                    alt={`EBINUM ${p.title}`}
                    className="w-full rounded-lg border border-[#DFE3EE]"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section
        id="features"
        className="py-28 px-6 bg-white border-y border-[#DFE3EE]"
      >
        <div className="max-w-6xl mx-auto">
          <div className="max-w-xl mb-16">
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold mb-4 tracking-tight">
              Why EBINUM
            </h2>
            <p className="text-[#4B5265] leading-relaxed">
              Built for regulated, high-performance payment systems — starting
              in Europe, built to expand.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-px bg-[#DFE3EE] rounded-2xl overflow-hidden border border-[#DFE3EE]">
            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={i} className="bg-white p-8">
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
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* EARLY ACCESS */}
      <section id="early-access" className="py-28 px-6">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold mb-4 tracking-tight">
              Request early access
            </h2>
            <p className="text-[#4B5265]">
              Join the private waitlist and help shape EBINUM before public
              launch.
            </p>
          </div>

          <div className="bg-white p-8 rounded-2xl border border-[#DFE3EE] space-y-4">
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
          </div>

          <p className="mt-6 text-sm text-[#9AA1B4] text-center">
            No spam. We respect your privacy. Early access is invite-only.
          </p>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-[#0B1220] text-[#9AA1B4] py-12 text-center">
        <div className="text-white font-['Space_Grotesk'] font-semibold text-lg mb-3">
          EBINUM Payments
        </div>
        <p className="text-sm">
          © 2026 EBINUM Payments. Built for the next generation of payment
          infrastructure.
        </p>
      </footer>
    </div>
  );
};

export default LandingPage;

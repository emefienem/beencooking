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
  TrendingUp,
  Lock,
} from "lucide-react";
import axios from "axios";
import transactionView from "@/assets/transactions.png";
import transactionIntelligence from "@/assets/transaction-intelli.png";
import riskIntelligence from "@/assets/risk-intelli.png";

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
        {
          headers: { "Content-Type": "application/json" },
        },
      );

      setSubmitStatus({
        type: "success",
        message: response.data.message,
      });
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
    <div className="min-h-screen bg-linear-to-br from-slate-50 via-white to-blue-50">
      {/* Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-blue-400 rounded-full blur-3xl opacity-10 animate-pulse" />
        <div className="absolute top-40 right-10 w-72 h-72 bg-purple-400 rounded-full blur-3xl opacity-10 animate-pulse delay-1000" />
        <div className="absolute -bottom-20 left-1/2 w-72 h-72 bg-pink-400 rounded-full blur-3xl opacity-10 animate-pulse delay-2000" />
      </div>

      {/* NAV */}
      <nav
        className={`fixed top-0 w-full z-50 transition-all duration-300 ${
          scrolled ? "bg-white/90 backdrop-blur-xl shadow-lg" : "bg-transparent"
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          {/* LOGO (SVG from /public) */}
          <div className="flex items-center">
            <img src="/ebinum-logo.svg" alt="EBINUM" className="h-8 md:h-9" />
          </div>

          <div className="hidden md:flex items-center space-x-8">
            <a href="/docs" className="text-slate-700 hover:text-blue-600">
              Docs
            </a>
            <a href="#features" className="text-slate-700 hover:text-blue-600">
              Features
            </a>
            <a href="#preview" className="text-slate-700 hover:text-blue-600">
              Preview
            </a>
            <a
              href="#early-access"
              className="px-6 py-2.5 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-full"
            >
              Get Early Access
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

        {/* Mobile menu (simple) */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white/95 backdrop-blur-xl border-t">
            <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col gap-4">
              <a
                href="/docs"
                className="text-slate-700 hover:text-blue-600"
                onClick={() => setMobileMenuOpen(false)}
              >
                Docs
              </a>
              <a
                href="#features"
                className="text-slate-700 hover:text-blue-600"
                onClick={() => setMobileMenuOpen(false)}
              >
                Features
              </a>
              <a
                href="#preview"
                className="text-slate-700 hover:text-blue-600"
                onClick={() => setMobileMenuOpen(false)}
              >
                Preview
              </a>
              <a
                href="#early-access"
                className="inline-flex justify-center px-6 py-3 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-full"
                onClick={() => setMobileMenuOpen(false)}
              >
                Get Early Access
              </a>
            </div>
          </div>
        )}
      </nav>

      {/* HERO */}
      <section className="pt-32 pb-24 px-6 text-center">
        <div className="max-w-5xl mx-auto">
          {/* Optional brand mark above hero */}
          <img
            src="/ebinum-favicon.svg"
            alt="EBINUM mark"
            className="h-14 mx-auto mb-6"
          />

          <div className="inline-flex items-center space-x-2 bg-blue-50 text-blue-600 px-5 py-2.5 rounded-full mb-8 border">
            <Sparkles className="w-4 h-4" />
            <span>Beyond payments into intelligence</span>
          </div>

          <h1 className="text-5xl md:text-7xl font-extrabold mb-8">
            Payments that do more than
            <br />
            <span className="bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
              move money
            </span>
          </h1>

          <p className="text-xl md:text-2xl text-slate-600 mb-12 max-w-3xl mx-auto">
            EBINUM is building a payment intelligence network for Europe's most
            complex payment environments — designed to help merchants
            understand, optimize, and protect every transaction.
          </p>

          <button
            onClick={() =>
              document
                .getElementById("early-access")
                ?.scrollIntoView({ behavior: "smooth" })
            }
            className="px-8 py-4 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-full text-lg font-semibold"
          >
            Request Early Access
          </button>

          <div className="mt-10 flex justify-center space-x-8 text-sm text-slate-500">
            <div className="flex items-center space-x-2">
              <Lock className="w-4 h-4" />
              <span>Invite-only access</span>
            </div>
            <div className="flex items-center space-x-2">
              <TrendingUp className="w-4 h-4" />
              <span>Launching in Europe</span>
            </div>
          </div>
        </div>
      </section>

      {/* STATS */}
      <section className="py-12 bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 text-white">
        <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-8 text-center">
          <div>
            <div className="text-4xl font-bold">99.9%</div>
            <div className="text-blue-100">Uptime Target</div>
          </div>
          <div>
            <div className="text-4xl font-bold">&lt;200ms</div>
            <div className="text-purple-100">Response Time</div>
          </div>
          <div>
            <div className="text-4xl font-bold">EU → Global</div>
            <div className="text-pink-100">Expansion Strategy</div>
          </div>
        </div>
      </section>

      {/* PRODUCT PREVIEW */}
      <section id="preview" className="py-24 px-6 bg-slate-50">
        <div className="max-w-7xl mx-auto text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">
            See EBINUM in Action
          </h2>
          <p className="text-xl text-slate-600 max-w-2xl mx-auto">
            A glimpse into the platform that's redefining payment infrastructure
          </p>
        </div>

        <div className="max-w-6xl mx-auto space-y-12">
          {/* Screenshot 1 */}
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="p-6 border-b bg-slate-50">
              <h3 className="text-xl font-bold">Transaction View</h3>
              <p className="text-slate-600">Every transaction, occurred</p>
            </div>
            <div className="p-4 bg-slate-100">
              <img
                src={transactionView}
                alt="EBINUM Transaction View"
                className="w-full rounded-lg shadow-lg"
              />
            </div>
          </div>

          {/* Screenshot 2 */}
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="p-6 border-b bg-slate-50">
              <h3 className="text-xl font-bold">Transaction Intelligence</h3>
              <p className="text-slate-600">Every payment, fully understood.</p>
            </div>
            <div className="p-4 bg-slate-100">
              <img
                src={transactionIntelligence}
                alt="EBINUM Transaction Intelligence"
                className="w-full rounded-lg shadow-lg"
              />
            </div>
          </div>

          {/* Screenshot 3 */}
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="p-6 border-b bg-slate-50">
              <h3 className="text-xl font-bold">Risk Intelligence</h3>
              <p className="text-slate-600">
                Built-in risk intelligence — not bolt-ons.
              </p>
            </div>
            <div className="p-4 bg-slate-100">
              <img
                src={riskIntelligence}
                alt="EBINUM Risk Intelligence"
                className="w-full rounded-lg shadow-lg"
              />
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="py-24 px-6">
        <div className="max-w-7xl mx-auto text-center mb-20">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">Why EBINUM</h2>
          <p className="text-xl text-slate-600 max-w-2xl mx-auto">
            Built for regulated, high-performance payment systems, starting in
            Europe, expanding globally.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 max-w-7xl mx-auto">
          {[
            {
              icon: <Zap />,
              title: "Remove Friction",
              desc: "Intelligent routing to reduce failures and drop-offs.",
            },
            {
              icon: <Shield />,
              title: "Reduce Risk",
              desc: "Real-time intelligence to detect fraud before losses occur.",
            },
            {
              icon: <Globe />,
              title: "Global-ready",
              desc: "Designed in Europe, adaptable to emerging markets like Africa.",
            },
            {
              icon: <Code />,
              title: "Developer-first",
              desc: "Clean APIs, predictable behavior, no black boxes.",
            },
            {
              icon: <Check />,
              title: "Transparent Decisions",
              desc: "Every transaction is explainable and auditable.",
            },
            {
              icon: <Sparkles />,
              title: "Future-ready",
              desc: "Payments now, automation and intelligence next.",
            },
          ].map((f, i) => (
            <div
              key={i}
              className="p-8 bg-white rounded-2xl border hover:shadow-xl"
            >
              <div className="w-12 h-12 bg-blue-600 text-white flex items-center justify-center rounded-xl mb-4">
                {f.icon}
              </div>
              <h3 className="text-xl font-bold mb-2">{f.title}</h3>
              <p className="text-slate-600">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* EARLY ACCESS */}
      <section id="early-access" className="py-24 px-6 text-center">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-4xl font-bold mb-6">Request Early Access</h2>
          <p className="text-xl text-slate-600 mb-10">
            Join the private waitlist and help shape EBINUM before public
            launch.
          </p>

          <div className="bg-white p-8 rounded-2xl shadow-xl space-y-5">
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              placeholder="Email address"
              className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none transition-colors text-lg"
              required
            />

            <select
              name="role"
              value={formData.role}
              onChange={handleInputChange}
              className="w-full px-5 py-4 border rounded-xl"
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
                  className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl"
                  required
                />

                <select
                  name="industry"
                  value={formData.industry}
                  onChange={handleInputChange}
                  className="w-full px-5 py-4 border rounded-xl"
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
                  className="w-full px-5 py-4 border rounded-xl"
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
              className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none transition-colors text-lg"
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
                className="w-full px-5 py-4 border rounded-xl"
              >
                ...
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
              className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl resize-none"
              required
            />

            <textarea
              name="message"
              value={formData.message}
              onChange={handleInputChange}
              placeholder="Tell us about your payment needs (optional)"
              rows={3}
              className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none transition-colors text-lg resize-none"
            />
            {submitStatus.type && (
              <div
                className={`p-4 rounded-xl ${
                  submitStatus.type === "success"
                    ? "bg-green-50 text-green-700 border border-green-200"
                    : "bg-red-50 text-red-700 border border-red-200"
                }`}
              >
                {submitStatus.message}
              </div>
            )}
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className={`w-full py-4 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-xl font-semibold cursor-pointer ${
                isSubmitting
                  ? "opacity-50 cursor-not-allowed"
                  : "hover:scale-105"
              }`}
            >
              {isSubmitting ? "Submitting..." : "Join the Early Access List"}
            </button>
          </div>

          <p className="mt-6 text-sm text-slate-500">
            No spam. We respect your privacy. Early access is invite-only.
          </p>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-slate-900 text-slate-400 py-12 text-center">
        <div className="text-white font-bold text-xl mb-4">EBINUM</div>
        <p className="text-sm">
          © 2025 EBINUM. Built for the next generation of global payments.
        </p>
      </footer>
    </div>
  );
};

export default LandingPage;

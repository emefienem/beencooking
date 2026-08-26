import { useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import axios from "axios";
import { motion } from "motion/react";

const providerOptions = [
  "Stripe",
  "Adyen",
  "Checkout.com",
  "PayPal",
  "Braintree",
  "Mollie",
  "Other",
];

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
  },
};

function EarlyAccessPage() {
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

  const MERCHANT_URL = import.meta.env.VITE_MERCHANT_URL;

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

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
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Manrope:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');
      `}</style>

      <nav className="border-b border-[#DFE3EE] bg-white/80 backdrop-blur-xl">
        <div className="max-w-3xl mx-auto px-6 h-20 flex items-center">
          <a
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#4B5265] hover:text-[#0B1220] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to EBINUM
          </a>
        </div>
      </nav>

      <section className="py-20 px-6">
        <div className="max-w-2xl mx-auto">
          <motion.div
            initial="hidden"
            animate="show"
            variants={fadeUp}
            className="text-center mb-12"
          >
            <div className="inline-flex items-center gap-2 bg-white text-[#4B5265] px-4 py-2 rounded-full mb-6 border border-[#DFE3EE] text-sm">
              Invite-only · building in Europe
            </div>
            <h1 className="font-['Space_Grotesk'] text-4xl md:text-5xl font-semibold mb-4 tracking-tight">
              Request early access
            </h1>
            <p className="text-[#4B5265] leading-relaxed">
              Join the private waitlist and help shape EBINUM before public
              launch. Tell us a bit about what you're building.
            </p>
          </motion.div>

          <motion.div
            initial="hidden"
            animate="show"
            variants={{
              hidden: fadeUp.hidden,
              show: {
                ...fadeUp.show,
                transition: { ...fadeUp.show.transition, delay: 0.1 },
              },
            }}
            className="bg-white p-8 rounded-2xl border border-[#DFE3EE] shadow-sm space-y-4"
          >
            {submitStatus.type === "success" ? (
              <div className="py-8 text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600 mb-4">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h2 className="font-['Space_Grotesk'] text-xl font-semibold mb-2">
                  You're on the list
                </h2>
                <p className="text-sm text-[#4B5265] leading-relaxed">
                  {submitStatus.message}
                </p>
                <a
                  href="/"
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[#0B1220] hover:text-[#4B5265]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to homepage
                </a>
              </div>
            ) : (
              <>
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
                      <option value="">
                        Monthly payment volume (optional)
                      </option>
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
                    <option value="">
                      Current payment provider (optional)
                    </option>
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

                {submitStatus.type === "error" && (
                  <div className="p-4 rounded-xl text-sm bg-red-50 text-red-700 border border-red-200">
                    {submitStatus.message}
                  </div>
                )}

                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className={`w-full py-3.5 bg-primary text-white rounded-xl font-semibold transition-opacity ${
                    isSubmitting
                      ? "opacity-50 cursor-not-allowed"
                      : "hover:opacity-90 cursor-pointer"
                  }`}
                >
                  {isSubmitting
                    ? "Submitting..."
                    : "Join the early access list"}
                </button>
              </>
            )}
          </motion.div>

          <p className="mt-6 text-sm text-[#9AA1B4] text-center">
            No spam. We respect your privacy. Early access is invite-only.
          </p>
        </div>
      </section>
    </div>
  );
}

export default EarlyAccessPage;

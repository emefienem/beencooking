import { useState } from "react";
import { motion } from "motion/react";
import {
  CreditCard,
  ShieldCheck,
  Activity,
  Scale,
  Webhook,
  ArrowRight,
  Loader2,
} from "lucide-react";
import api from "../api/client";

const sections = [
  {
    icon: CreditCard,
    title: "Payment processing",
    body: "Create and simulate payments",
  },
  {
    icon: ShieldCheck,
    title: "Risk intelligence",
    body: "Understand why transactions are accepted or declined",
  },
  {
    icon: Activity,
    title: "Transaction intelligence",
    body: "Turn payment outcomes into explanations",
  },
  {
    icon: Scale,
    title: "Refunds & disputes",
    body: "Explore the operational lifecycle",
  },
  {
    icon: Webhook,
    title: "Webhooks",
    body: "See how payment events move through the platform",
  },
];

export default function DemoLandingPage() {
  const [entering, setEntering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleEnterDemo = async () => {
    setEntering(true);
    setError(null);
    try {
      const result = await api.enterDemo();

      window.location.href = result.redirectUrl;
    } catch (error) {
      console.error("Failed to enter demo:", error);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] text-[#0B1220] font-['Manrope'] flex items-center justify-center px-6 py-16">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Manrope:wght@400;500;600;700&display=swap');
      `}</style>

      <div className="max-w-2xl w-full text-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <p className="font-['IBM_Plex_Mono'] text-xs tracking-widest text-[#9AA1B4] mb-4">
            EBINUM PAYMENTS
          </p>
          <h1 className="font-['Space_Grotesk'] text-3xl md:text-4xl font-semibold tracking-tight mb-4">
            Payment infrastructure with intelligence built in.
          </h1>
          <p className="text-[#4B5265] leading-relaxed max-w-lg mx-auto">
            Explore a working sandbox of EBINUM's payment processing and
            intelligence platform.
          </p>
        </motion.div>

        <div className="h-px bg-[#DFE3EE] my-10" />

        <motion.div
          initial="hidden"
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.08 } } }}
          className="grid sm:grid-cols-2 gap-4 text-left mb-10"
        >
          {sections.map((s) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.title}
                variants={{
                  hidden: { opacity: 0, y: 10 },
                  show: { opacity: 1, y: 0 },
                }}
                className="rounded-xl border border-[#DFE3EE] bg-white p-4"
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <Icon className="w-4 h-4 text-[#0B1220]" />
                  <span className="font-['Space_Grotesk'] text-sm font-semibold">
                    {s.title}
                  </span>
                </div>
                <p className="text-[13px] text-[#4B5265] leading-relaxed">
                  {s.body}
                </p>
              </motion.div>
            );
          })}
        </motion.div>

        <button
          onClick={handleEnterDemo}
          disabled={entering}
          className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#0B1220] text-white rounded-full font-semibold hover:bg-[#1A2340] transition-colors disabled:opacity-60"
        >
          {entering ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Setting up your sandbox…
            </>
          ) : (
            <>
              Enter Demo
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <p className="mt-6 text-xs text-[#9AA1B4]">
          No signup required — you'll be dropped straight into a sandboxed
          test-mode merchant account.
        </p>
      </div>
    </div>
  );
}

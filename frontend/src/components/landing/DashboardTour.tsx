import { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  CreditCard,
  ShieldCheck,
  Bell,
  Search,
  MousePointer2,
  CheckCircle2,
  Scale,
  RotateCcw,
  Receipt,
} from "lucide-react";
import { motion, useInView, AnimatePresence } from "motion/react";

const navItems = [
  { icon: LayoutDashboard, label: "Overview", active: true },
  { icon: Receipt, label: "Transactions" },
  { icon: CreditCard, label: "Payment Link" },
  { icon: ShieldCheck, label: "Risk Intelligence" },
  { icon: Scale, label: "Disputes" },
  { icon: RotateCcw, label: "Refunds" },
];

const statTiles = [
  { label: "Processed today", target: 48291, prefix: "€" },
  { label: "Success rate", target: 98, suffix: "%" },
  { label: "Avg. risk score", target: 24, suffix: "/100" },
];

const feedEvents = [
  { id: 1, text: "Payment succeeded — €412.00" },
  { id: 2, text: "Risk check passed — score 18" },
  { id: 3, text: "Payout sent — €2,140.00" },
  { id: 4, text: "Webhook delivered — 200 OK" },
  { id: 5, text: "New dispute opened" },
];

const barHeights = [40, 65, 50, 80, 60, 95, 70];

function useCountUp(target: number, inView: boolean, duration = 1400) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!inView) return;
    let start: number | null = null;
    let raf: number;
    const step = (ts: number) => {
      if (start === null) start = ts;
      const progress = Math.min((ts - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(eased * target));
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [inView, target, duration]);
  return value;
}

function StatTile({
  label,
  target,
  prefix,
  suffix,
  inView,
}: {
  label: string;
  target: number;
  prefix?: string;
  suffix?: string;
  inView: boolean;
}) {
  const value = useCountUp(target, inView);
  return (
    <div className="rounded-xl border border-[#EEF0F8] p-4">
      <div className="font-['Space_Grotesk'] text-xl font-bold text-[#0B1220]">
        {prefix}
        {value.toLocaleString()}
        {suffix}
      </div>
      <div className="text-[11px] text-[#9AA1B4] mt-1">{label}</div>
    </div>
  );
}

export function DashboardTour() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });
  const [feedIndex, setFeedIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setFeedIndex((i) => (i + 1) % feedEvents.length);
    }, 2600);
    return () => clearInterval(interval);
  }, []);

  const visibleFeed = [
    feedEvents[feedIndex],
    feedEvents[(feedIndex + 1) % feedEvents.length],
    feedEvents[(feedIndex + 2) % feedEvents.length],
  ];

  return (
    <div ref={ref} className="relative">
      <div className="absolute -inset-2 bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 rounded-[28px] opacity-10 blur-2xl" />

      <div className="relative rounded-2xl border border-[#DFE3EE] bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#DFE3EE] bg-[#FAFBFD]">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F57]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#FEBC2E]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#28C840]" />
          </div>
          <div className="flex-1 flex items-center justify-center">
            <div className="flex items-center gap-1.5 bg-white border border-[#DFE3EE] rounded-full px-3 py-1 text-[11px] text-[#9AA1B4] font-['IBM_Plex_Mono']">
              <ShieldCheck className="w-3 h-3 text-emerald-500" />
              ebinumpay.com/dashboard
            </div>
          </div>
        </div>

        <div className="flex h-95">
          <div className="hidden sm:flex w-44 shrink-0 flex-col border-r border-[#EEF0F8] bg-[#FAFBFD] py-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className={`mx-3 mb-1 flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium ${
                    item.active ? "bg-[#0B1220] text-white" : "text-[#4B5265]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </div>
              );
            })}
          </div>

          <div className="flex-1 p-5 overflow-hidden">
            <div className="flex items-center justify-between mb-5">
              <div>
                <div className="font-['Space_Grotesk'] text-sm font-semibold text-[#0B1220]">
                  Overview
                </div>
                <div className="text-[11px] text-[#9AA1B4]">
                  Live · updated seconds ago
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg border border-[#EEF0F8] flex items-center justify-center text-[#9AA1B4]">
                  <Search className="w-3.5 h-3.5" />
                </div>
                <div className="relative w-7 h-7 rounded-lg border border-[#EEF0F8] flex items-center justify-center text-[#9AA1B4]">
                  <Bell className="w-3.5 h-3.5" />
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-pink-500" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-5">
              {statTiles.map((s) => (
                <StatTile key={s.label} {...s} inView={inView} />
              ))}
            </div>

            <div className="rounded-xl border border-[#EEF0F8] p-4 mb-5">
              <div className="flex items-end justify-between h-20 gap-2">
                {barHeights.map((h, i) => (
                  <motion.div
                    key={i}
                    className="flex-1 rounded-t-md bg-linear-to-t from-blue-600 to-purple-500"
                    initial={{ height: 0 }}
                    animate={inView ? { height: `${h}%` } : {}}
                    transition={{
                      duration: 0.6,
                      delay: 0.1 * i,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="text-[11px] font-semibold text-[#9AA1B4] mb-2 uppercase tracking-wide">
              Activity
            </div>
            <div className="space-y-1.5 relative h-26">
              <AnimatePresence initial={false}>
                {visibleFeed.map((ev, i) => (
                  <motion.div
                    key={`${ev.id}-${feedIndex}-${i}`}
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1 - i * 0.25, y: i * 32 }}
                    exit={{ opacity: 0, y: 20 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                    className="absolute inset-x-0 flex items-center gap-2 rounded-lg border border-[#EEF0F8] bg-[#FAFBFD] px-3 py-2 text-[12px] text-[#0B1220]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    {ev.text}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      <motion.div
        className="hidden lg:flex absolute items-center justify-center text-[#0B1220]"
        style={{ top: "18%", left: "62%" }}
        animate={{
          top: ["18%", "34%", "34%", "18%"],
          left: ["62%", "70%", "70%", "62%"],
        }}
        transition={{
          duration: 6,
          repeat: Infinity,
          times: [0, 0.4, 0.6, 1],
          ease: "easeInOut",
        }}
      >
        <MousePointer2 className="w-4 h-4 fill-[#0B1220]" />
      </motion.div>
    </div>
  );
}

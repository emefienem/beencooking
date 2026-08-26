import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { Activity, TrendingUp, ShieldCheck, Zap } from "lucide-react";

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

function FloatingChip({
  icon: Icon,
  label,
  value,
  className,
  delay,
  cardX,
  cardY,
}: {
  icon: any;
  label: string;
  value: string;
  className: string;
  delay: number;
  cardX: MotionValue<number>;
  cardY: MotionValue<number>;
}) {
  // chips drift opposite to the card's tilt, at a shallower depth —
  // this is what sells "floating in front of" rather than "stuck to"
  const x = useTransform(cardX, [-20, 20], [8, -8]);
  const y = useTransform(cardY, [-20, 20], [8, -8]);

  return (
    <motion.div
      style={{ x, y }}
      initial={{ opacity: 0, scale: 0.85, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      className={`absolute z-20 ${className}`}
    >
      <motion.div
        animate={{ y: [0, -8, 0] }}
        transition={{
          duration: 4 + delay,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="flex items-center gap-2.5 rounded-2xl border border-[#DFE3EE] bg-white/90 backdrop-blur-md px-3.5 py-2.5 shadow-lg"
      >
        <div className="w-7 h-7 rounded-lg bg-[#EEF0F8] flex items-center justify-center shrink-0">
          <Icon className="w-3.5 h-3.5 text-[#0B1220]" />
        </div>
        <div>
          <div className="font-['Space_Grotesk'] text-[13px] font-bold text-[#0B1220] leading-none">
            {value}
          </div>
          <div className="text-[10px] text-[#9AA1B4] mt-0.5">{label}</div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function HeroCard() {
  const ref = useRef<HTMLDivElement>(null);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 150, damping: 20 });
  const y = useSpring(rawY, { stiffness: 150, damping: 20 });

  const rotateX = useTransform(y, [-20, 20], [8, -8]);
  const rotateY = useTransform(x, [-20, 20], [-8, 8]);
  const glowX = useTransform(x, [-20, 20], [30, 70]);
  const glowY = useTransform(y, [-20, 20], [30, 70]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rawX.set(px * 40);
    rawY.set(py * 40);
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <div className="relative" style={{ perspective: 1200 }}>
      {/* back-layer card for depth — visible sliver behind the main card */}
      <motion.div
        initial={{ opacity: 0, x: 30, y: 30 }}
        animate={{ opacity: 1, x: 18, y: 18 }}
        transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-0 rounded-2xl border border-[#DFE3EE] bg-white/60 shadow-lg -z-10"
      />

      <motion.div
        ref={ref}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        initial={{ opacity: 0, x: 40 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
        className="relative"
      >
        <motion.div
          className="absolute -inset-1 rounded-3xl blur-xl"
          style={{
            background: useTransform(
              [glowX, glowY],
              ([gx, gy]: number[]) =>
                `radial-gradient(circle at ${gx}% ${gy}%, rgba(37,99,235,0.35), rgba(147,51,234,0.25) 45%, transparent 75%)`,
            ),
          }}
        />

        <div className="relative bg-white rounded-2xl border border-[#DFE3EE] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#DFE3EE] bg-[#FAFBFD]">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <Activity className="w-4 h-4 text-[#4B5265]" />
              <span className="font-['Space_Grotesk'] text-sm font-semibold">
                Payment event timeline
              </span>
            </div>
            <span className="font-['IBM_Plex_Mono'] text-[11px] text-[#4B5265] bg-[#EEF0F8] px-2 py-1 rounded">
              txn_8f21c4
            </span>
          </div>

          <div
            className="px-5 py-5 space-y-4"
            style={{ transform: "translateZ(20px)" }}
          >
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

      <FloatingChip
        icon={ShieldCheck}
        label="Risk score"
        value="12 / 100"
        className="-top-6 -left-8"
        delay={0.9}
        cardX={x}
        cardY={y}
      />
      <FloatingChip
        icon={Zap}
        label="Settled in"
        value="1.4s"
        className="top-1/3 -right-10"
        delay={1.1}
        cardX={x}
        cardY={y}
      />
      <FloatingChip
        icon={TrendingUp}
        label="Success rate"
        value="98.4%"
        className="-bottom-6 left-10"
        delay={1.3}
        cardX={x}
        cardY={y}
      />
    </div>
  );
}

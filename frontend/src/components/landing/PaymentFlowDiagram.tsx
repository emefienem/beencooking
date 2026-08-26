import { User, ShieldCheck, Landmark, ArrowDown } from "lucide-react";
import { motion, useInView } from "motion/react";
import { useRef } from "react";

const FLOW_PATH_DESKTOP =
  "M40,110 C220,20 300,20 450,110 C600,200 680,200 860,110";
const FLOW_PATH_MOBILE =
  "M60,20 C140,120 -20,160 60,260 C140,360 -20,400 60,500";

const dots = [
  { delay: 0, color: "#2563eb" },
  { delay: 1.3, color: "#9333ea" },
  { delay: 2.6, color: "#db2777" },
];

const nodes = [
  { icon: User, label: "Customer", accent: false },
  { icon: ShieldCheck, label: "EBINUM", accent: true },
  { icon: Landmark, label: "Merchant bank", accent: false },
];

function FlowNode({
  icon: Icon,
  label,
  accent,
}: {
  icon: any;
  label: string;
  accent: boolean;
}) {
  if (accent) {
    return (
      <div className="flex flex-col items-center gap-2 shrink-0">
        <motion.div
          className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#0B1220] shadow-lg flex items-center justify-center"
          animate={{ scale: [1, 1.06, 1] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        >
          <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
        </motion.div>
        <span className="text-[11px] font-semibold text-[#0B1220] font-['Space_Grotesk'] text-center">
          {label}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2 shrink-0">
      <div className="w-14 h-14 rounded-2xl bg-white border border-[#DFE3EE] shadow-md flex items-center justify-center">
        <Icon className="w-5 h-5 text-[#4B5265]" />
      </div>
      <span className="text-[11px] font-medium text-[#4B5265] font-['Space_Grotesk'] text-center whitespace-nowrap">
        {label}
      </span>
    </div>
  );
}

export function PaymentFlowDiagram() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });

  return (
    <div ref={ref} className="relative w-full">
      {/* MOBILE: vertical stacked flow */}
      <div className="sm:hidden relative flex flex-col items-center justify-between py-4 min-h-105">
        <svg
          viewBox="0 0 120 520"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
          fill="none"
        >
          <motion.path
            d={FLOW_PATH_MOBILE}
            stroke="#DFE3EE"
            strokeWidth={2}
            strokeDasharray="6 8"
            initial={{ pathLength: 0 }}
            animate={inView ? { pathLength: 1 } : {}}
            transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>

        {inView &&
          dots.map((dot, i) => (
            <motion.div
              key={i}
              className="absolute w-3 h-3 rounded-full shadow-[0_0_12px_rgba(37,99,235,0.6)]"
              style={{
                background: dot.color,
                offsetPath: `path("${FLOW_PATH_MOBILE}")`,
                offsetRotate: "0deg",
                top: 0,
                left: "50%",
                marginLeft: "-6px",
                offsetDistance: "0%",
              }}
              animate={{ offsetDistance: ["0%", "100%"] }}
              transition={{
                duration: 3.6,
                repeat: Infinity,
                delay: dot.delay,
                ease: "easeInOut",
              }}
            />
          ))}

        <div className="relative z-10 flex flex-col items-center justify-between h-full w-full">
          {nodes.map((node, i) => (
            <div key={node.label} className="flex flex-col items-center">
              <FlowNode {...node} />
              {i < nodes.length - 1 && (
                <ArrowDown className="w-4 h-4 text-[#DFE3EE] my-3" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* DESKTOP/TABLET: horizontal flow */}
      <div className="hidden sm:block relative h-55 w-full">
        <svg
          viewBox="0 0 900 220"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
          fill="none"
        >
          <motion.path
            d={FLOW_PATH_DESKTOP}
            stroke="#DFE3EE"
            strokeWidth={2}
            strokeDasharray="6 8"
            initial={{ pathLength: 0 }}
            animate={inView ? { pathLength: 1 } : {}}
            transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>

        {inView &&
          dots.map((dot, i) => (
            <motion.div
              key={i}
              className="absolute w-3 h-3 rounded-full shadow-[0_0_12px_rgba(37,99,235,0.6)]"
              style={{
                background: dot.color,
                offsetPath: `path("${FLOW_PATH_DESKTOP}")`,
                offsetRotate: "0deg",
                top: 0,
                left: 0,
              }}
              animate={{ offsetDistance: ["0%", "100%"] }}
              transition={{
                duration: 3.6,
                repeat: Infinity,
                delay: dot.delay,
                ease: "easeInOut",
              }}
            />
          ))}

        <div className="absolute left-0 top-[42%] -translate-y-1/2">
          <FlowNode {...nodes[0]} />
        </div>
        <div className="absolute left-1/2 -translate-x-1/2 top-[42%] -translate-y-1/2">
          <FlowNode {...nodes[1]} />
        </div>
        <div className="absolute right-0 top-[42%] -translate-y-1/2">
          <FlowNode {...nodes[2]} />
        </div>
      </div>
    </div>
  );
}

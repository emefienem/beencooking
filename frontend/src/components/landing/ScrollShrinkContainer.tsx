import { useRef, type ReactNode } from "react";
import {
  motion,
  useScroll,
  useTransform,
  useSpring,
  useReducedMotion,
} from "motion/react";

interface ScrollShrinkContainerProps {
  children: ReactNode;
  /** Extra scroll distance (in vh) the shrink animates over, after the initial 100vh */
  scrollRoomVh?: number;
  minScale?: number;
  maxRadius?: number;
}

export function ScrollShrinkContainer({
  children,
  scrollRoomVh = 55,
  minScale = 0.92,
  maxRadius = 32,
}: ScrollShrinkContainerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  const pinFraction = scrollRoomVh / (100 + scrollRoomVh);

  const rawScale = useTransform(
    scrollYProgress,
    [0, pinFraction],
    [1, prefersReducedMotion ? 1 : minScale],
    { clamp: true },
  );
  const rawRadius = useTransform(
    scrollYProgress,
    [0, pinFraction],
    [0, prefersReducedMotion ? 0 : maxRadius],
    { clamp: true },
  );

  const scale = useSpring(rawScale, { stiffness: 220, damping: 32 });
  const radius = useSpring(rawRadius, { stiffness: 220, damping: 32 });

  return (
    <div
      ref={containerRef}
      style={{ height: `${100 + scrollRoomVh}vh` }}
      className="relative"
    >
      <motion.div
        style={{ scale, borderRadius: radius }}
        className="sticky top-0 h-screen w-full overflow-hidden origin-center"
      >
        {children}
      </motion.div>
    </div>
  );
}

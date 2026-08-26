import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  motion,
  useScroll,
  useTransform,
  useSpring,
  useReducedMotion,
} from "motion/react";

interface ScrollShrinkContainerProps {
  children: ReactNode;
  scrollRoomVh?: number;
  minScale?: number;
  maxRadius?: number;
  disableOnMobile?: boolean;
}

export function ScrollShrinkContainer({
  children,
  scrollRoomVh = 55,
  minScale = 0.92,
  maxRadius = 32,
  disableOnMobile = false,
}: ScrollShrinkContainerProps) {
  const [isMobile, setIsMobile] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!disableOnMobile) {
      setIsMobile(false);
      return;
    }

    const mediaQuery = window.matchMedia("(max-width: 767px)");

    const handleChange = () => {
      setIsMobile(mediaQuery.matches);
    };

    handleChange();

    mediaQuery.addEventListener("change", handleChange);

    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, [disableOnMobile]);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  const pinFraction = scrollRoomVh / (100 + scrollRoomVh);

  const shouldAnimate = !prefersReducedMotion && !(disableOnMobile && isMobile);

  const rawScale = useTransform(
    scrollYProgress,
    [0, pinFraction],
    [1, shouldAnimate ? minScale : 1],
    { clamp: true },
  );
  const rawRadius = useTransform(
    scrollYProgress,
    [0, pinFraction],
    [0, shouldAnimate ? maxRadius : 0],
    { clamp: true },
  );

  const scale = useSpring(rawScale, { stiffness: 220, damping: 32 });
  const radius = useSpring(rawRadius, { stiffness: 220, damping: 32 });

  const containerHeight =
    disableOnMobile && isMobile ? "100vh" : `${100 + scrollRoomVh}vh`;

  return (
    <div
      ref={containerRef}
      style={{ height: containerHeight }}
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

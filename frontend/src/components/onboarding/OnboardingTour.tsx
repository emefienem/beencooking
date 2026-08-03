import { useEffect, useLayoutEffect, useState } from "react";
import { X } from "lucide-react";

export interface TourStep {
  target: string; // CSS selector, e.g. '[data-tour="nav-dashboard"]'
  title: string;
  description: string;
  placement?: "top" | "bottom";
}

interface OnboardingTourProps {
  steps: TourStep[];
  onComplete: () => void;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PADDING = 8;

export function OnboardingTour({ steps, onComplete }: OnboardingTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const step = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;

  useLayoutEffect(() => {
    const measure = () => {
      const el = document.querySelector(step.target);
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setRect({
        top: r.top - PADDING,
        left: r.left - PADDING,
        width: r.width + PADDING * 2,
        height: r.height + PADDING * 2,
      });
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };

    measure();
    window.addEventListener("resize", measure);
    const timeout = setTimeout(measure, 250); // catch late-mounted targets
    return () => {
      window.removeEventListener("resize", measure);
      clearTimeout(timeout);
    };
  }, [step.target]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onComplete();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onComplete]);

  const handleNext = () => (isLast ? onComplete() : setStepIndex((i) => i + 1));
  const handleBack = () => setStepIndex((i) => Math.max(0, i - 1));

  // Target not found (e.g. sidebar collapsed) — fall back to a centered card
  if (!rect) {
    return (
      <div className="fixed inset-0 z-100 grid place-items-center bg-black/60 p-4">
        <TourCard
          step={step}
          stepIndex={stepIndex}
          total={steps.length}
          isLast={isLast}
          onNext={handleNext}
          onBack={handleBack}
          onSkip={onComplete}
        />
      </div>
    );
  }

  const placement = step.placement ?? "bottom";
  const tooltipTop =
    placement === "bottom" ? rect.top + rect.height + 12 : undefined;
  const tooltipBottom =
    placement === "top" ? window.innerHeight - rect.top + 12 : undefined;

  return (
    <div className="fixed inset-0 z-100">
      {/* Spotlight: giant box-shadow dims everything except the target */}
      <div
        className="fixed rounded-xl transition-all duration-300 ease-out pointer-events-none"
        style={{
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          boxShadow: "0 0 0 9999px rgba(15, 23, 22, 0.65)",
        }}
      />
      {/* Click outside the card = skip */}
      <div className="fixed inset-0" onClick={onComplete} />

      <div
        className="fixed z-101 w-[320px] max-w-[90vw]"
        style={{
          top: tooltipTop,
          bottom: tooltipBottom,
          left: Math.min(Math.max(rect.left, 16), window.innerWidth - 336),
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <TourCard
          step={step}
          stepIndex={stepIndex}
          total={steps.length}
          isLast={isLast}
          onNext={handleNext}
          onBack={handleBack}
          onSkip={onComplete}
        />
      </div>
    </div>
  );
}

function TourCard({
  step,
  stepIndex,
  total,
  isLast,
  onNext,
  onBack,
  onSkip,
}: {
  step: TourStep;
  stepIndex: number;
  total: number;
  isLast: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.45)]">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-[15px] font-bold text-foreground">
          {step.title}
        </h3>
        <button
          onClick={onSkip}
          aria-label="Skip tour"
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        {step.description}
      </p>

      <div className="mt-5 flex items-center justify-between">
        <div className="flex gap-1.5">
          {Array.from({ length: total }).map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${
                i === stepIndex ? "w-4 bg-primary" : "w-1.5 bg-border"
              }`}
            />
          ))}
        </div>
        <div className="flex items-center gap-2">
          {stepIndex > 0 && (
            <button
              onClick={onBack}
              className="text-[13px] font-medium text-muted-foreground hover:text-foreground"
            >
              Back
            </button>
          )}
          <button
            onClick={onSkip}
            className="text-[13px] font-medium text-muted-foreground hover:text-foreground"
          >
            Skip
          </button>
          <button
            onClick={onNext}
            className="rounded-lg bg-primary px-3.5 py-1.5 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {isLast ? "Finish" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}

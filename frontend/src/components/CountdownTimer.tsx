import { useEffect, useState } from "react";
import { Clock, AlertTriangle } from "lucide-react";

interface CountdownTimerProps {
  expiresAt: string;
  onExpire?: () => void;
}

export default function CountdownTimer({
  expiresAt,
  onExpire,
}: CountdownTimerProps) {
  const [timeLeft, setTimeLeft] = useState<{
    minutes: number;
    seconds: number;
    total: number;
  }>({ minutes: 0, seconds: 0, total: 0 });

  useEffect(() => {
    const calculateTimeLeft = () => {
      const now = new Date().getTime();
      const expiry = new Date(expiresAt).getTime();
      const difference = expiry - now;

      if (difference <= 0) {
        setTimeLeft({ minutes: 0, seconds: 0, total: 0 });
        if (onExpire) onExpire();
        return;
      }

      const minutes = Math.floor(difference / (1000 * 60));
      const seconds = Math.floor((difference / 1000) % 60);

      setTimeLeft({ minutes, seconds, total: difference });
    };

    calculateTimeLeft();
    const timer = setInterval(calculateTimeLeft, 1000);

    return () => clearInterval(timer);
  }, [expiresAt, onExpire]);

  const { minutes, seconds, total } = timeLeft;
  const isExpired = total <= 0;
  const isUrgent = total > 0 && total <= 2 * 60 * 1000; // Less than 2 minutes

  if (isExpired) {
    return (
      <div className="rounded-xl border border-destructive/25 bg-destructive/8 p-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="shrink-0 grid h-9 w-9 place-items-center rounded-full bg-destructive/12">
            <AlertTriangle className="w-4.5 h-4.5 text-destructive" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-destructive">
              Payment link expired
            </h3>
            <p className="text-[13px] text-destructive/80 mt-0.5">
              Ask the merchant for a new payment link to continue.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl p-4 mb-6 border transition-colors duration-300 ${
        isUrgent
          ? "bg-destructive/8 border-destructive/25"
          : "bg-accent/60 border-border"
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`shrink-0 grid h-9 w-9 place-items-center rounded-full ${
            isUrgent ? "bg-destructive/12" : "bg-accent"
          }`}
        >
          <Clock
            className={`w-4.5 h-4.5 ${
              isUrgent ? "text-destructive" : "text-secondary"
            } ${isUrgent ? "animate-pulse" : ""}`}
          />
        </div>
        <div className="flex-1">
          <h3
            className={`text-[13px] font-semibold ${
              isUrgent ? "text-destructive" : "text-foreground"
            }`}
          >
            {isUrgent ? "Expires soon" : "Time remaining"}
          </h3>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span
              className={`text-2xl font-display font-bold tabular-nums ${
                isUrgent ? "text-destructive" : "text-primary"
              }`}
            >
              {String(minutes).padStart(2, "0")}:
              {String(seconds).padStart(2, "0")}
            </span>
            <span
              className={`text-xs ${
                isUrgent ? "text-destructive/80" : "text-muted-foreground"
              }`}
            >
              min
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

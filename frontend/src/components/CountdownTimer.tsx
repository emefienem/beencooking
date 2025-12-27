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

      const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((difference % (1000 * 60)) / 1000);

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
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="shrink-0">
            <AlertTriangle className="w-6 h-6 text-red-600" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-red-900">
              Payment Link Expired
            </h3>
            <p className="text-sm text-red-700 mt-1">
              This payment link has expired. Please request a new payment link
              from the merchant.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-lg p-4 mb-6 transition-all duration-300 ${
        isUrgent
          ? "bg-red-50 border border-red-200 animate-pulse"
          : "bg-blue-50 border border-blue-200"
      }`}
    >
      <div className="flex items-center gap-3">
        <div className="shrink-0">
          <Clock
            className={`w-6 h-6 ${isUrgent ? "text-red-600" : "text-blue-600"}`}
          />
        </div>
        <div className="flex-1">
          <h3
            className={`text-sm font-semibold ${
              isUrgent ? "text-red-900" : "text-blue-900"
            }`}
          >
            {isUrgent ? "Payment expires soon!" : "Time remaining"}
          </h3>
          <div className="flex items-center gap-2 mt-1">
            <span
              className={`text-2xl font-bold tabular-nums ${
                isUrgent ? "text-red-700" : "text-blue-700"
              }`}
            >
              {String(minutes).padStart(2, "0")}:
              {String(seconds).padStart(2, "0")}
            </span>
            <span
              className={`text-sm ${
                isUrgent ? "text-red-600" : "text-blue-600"
              }`}
            >
              minutes
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

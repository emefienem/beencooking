function RiskInsight({
  score,
  level,
  recommendation,
}: {
  score: number;
  level: "LOW" | "MEDIUM" | "HIGH" | "BLOCKED";
  recommendation?: string;
}) {
  const levelStyles = {
    LOW: "text-green-700 bg-green-50 border-green-200",
    MEDIUM: "text-yellow-700 bg-yellow-50 border-yellow-200",
    HIGH: "text-red-700 bg-red-50 border-red-200",
    BLOCKED: "text-red-900 bg-red-100 border-red-400",
  };

  return (
    <div className={`border rounded-lg p-4 text-sm ${levelStyles[level]}`}>
      <div className="flex justify-between items-center mb-1">
        <span className="font-semibold">Risk Assessment</span>
        {level !== "BLOCKED" && <span className="font-mono">{score}/100</span>}
      </div>

      <p className="mb-1">
        Status: <span className="font-bold tracking-wide">{level}</span>
      </p>

      {recommendation && <p className="text-xs opacity-90">{recommendation}</p>}

      {level === "BLOCKED" && (
        <p className="mt-2 text-xs font-semibold uppercase">
          This payment cannot be processed
        </p>
      )}
    </div>
  );
}

export default RiskInsight;

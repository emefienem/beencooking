import type { KYCStatusResponse } from "@/types/kyc";

const STATUS_STYLES: Record<
  string,
  { label: string; badge: string; body: string }
> = {
  NOT_STARTED: {
    label: "Not started",
    badge: "bg-slate-100 text-slate-700",
    body: "Submit your business details to begin verification.",
  },
  PENDING: {
    label: "Under review",
    badge: "bg-amber-100 text-amber-800",
    body: "We're reviewing your submission. This usually takes 1–3 business days.",
  },
  APPROVED: {
    label: "Verified",
    badge: "bg-emerald-100 text-emerald-800",
    body: "Your business is verified. Live payments are enabled.",
  },
  REJECTED: {
    label: "Rejected",
    badge: "bg-red-100 text-red-800",
    body: "Your submission was rejected. Review the notes below and resubmit.",
  },
  REVOKED: {
    label: "Access revoked",
    badge: "bg-red-100 text-red-800",
    body: "Live access has been revoked. Contact support for details.",
  },
};

export function KYCStatusCard({ status }: { status: KYCStatusResponse }) {
  const cfg = STATUS_STYLES[status.kycStatus] ?? STATUS_STYLES.NOT_STARTED;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${cfg.badge}`}
        >
          {cfg.label}
        </span>
        {status.submission?.submittedAt && (
          <span className="text-xs text-slate-400">
            Submitted{" "}
            {new Date(status.submission.submittedAt).toLocaleDateString()}
          </span>
        )}
      </div>
      <p className="mt-3 text-sm text-slate-600">{cfg.body}</p>

      {status.kycStatus === "REJECTED" && status.submission?.reviewNotes && (
        <div className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="font-medium">Reviewer notes: </span>
          {status.submission.reviewNotes}
        </div>
      )}
    </div>
  );
}

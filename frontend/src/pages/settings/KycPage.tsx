"use client";

import { useEffect, useState } from "react";

import { KYCWizard } from "@/components/kyc/KYCWizard";
import { KYCStatusCard } from "@/components/kyc/KYCStatusCard";
import api from "@/api/client";
import type { KYCStatusResponse, SubmitKYCInput } from "@/types/kyc";

export default function KYCPage() {
  const [status, setStatus] = useState<KYCStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getKycStatus();
      setStatus(res);
    } catch (err: any) {
      setServerErrors([err.message]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (data: SubmitKYCInput) => {
    setSubmitting(true);
    setServerErrors([]);
    try {
      const isResubmit = status?.kycStatus === "REJECTED";
      await (isResubmit ? api.resubmitKyc(data) : api.submitKyc(data));
      await load();
    } catch (err: any) {
      // backend validation errors arrive as err.details from KYCValidationError responses
      setServerErrors(err.details ?? [err.message]);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-500">
        Loading verification status…
      </div>
    );
  }

  const showForm =
    status?.kycStatus === "NOT_STARTED" || status?.kycStatus === "REJECTED";

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-slate-900">
        Business verification
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        Complete verification to unlock live payments. Estimated time: 5–10
        minutes.
      </p>

      <div className="mt-6">{status && <KYCStatusCard status={status} />}</div>

      {showForm && (
        <div className="mt-8">
          <KYCWizard
            mode={status?.kycStatus === "REJECTED" ? "resubmit" : "submit"}
            submitting={submitting}
            serverErrors={serverErrors}
            onSubmit={handleSubmit}
          />
        </div>
      )}
    </div>
  );
}

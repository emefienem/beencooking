"use client";

import { useEffect, useState } from "react";

import { KYCWizard } from "@/components/kyc/KYCWizard";
import { KYCStatusCard } from "@/components/kyc/KYCStatusCard";
import api from "@/api/client";
import type { KYCStatusResponse, SubmitKYCInput } from "@/types/kyc";
import { IS_DEMO } from "@/config/app";

export default function KYCPage() {
  const [status, setStatus] = useState<KYCStatusResponse | null>(null);
  const [loading, setLoading] = useState(!IS_DEMO);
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
    if (!IS_DEMO) {
      load();
    }
  }, []);

  if (IS_DEMO) {
    return (
      <div className="w-full px-6 py-10">
        <h1 className="text-2xl font-semibold text-slate-900">
          Business verification
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Business verification is not required in the demo environment.
        </p>

        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">
            Demo environment
          </h2>

          <p className="mt-2 text-sm leading-6 text-slate-600">
            You are using a test merchant account. KYC and live payments are
            disabled in this environment, so you can explore the payment
            infrastructure without submitting business information.
          </p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (data: SubmitKYCInput) => {
    setSubmitting(true);
    setServerErrors([]);

    try {
      const isResubmit = status?.kycStatus === "REJECTED";

      await (isResubmit ? api.resubmitKyc(data) : api.submitKyc(data));

      await load();
    } catch (err: any) {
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
    <div className="w-full px-6 py-10">
      <h1 className="text-2xl font-semibold text-slate-900">
        Business verification
      </h1>

      <p className="mt-1 text-sm text-slate-500">
        Complete verification to unlock live payments. Estimated time: 5- 10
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

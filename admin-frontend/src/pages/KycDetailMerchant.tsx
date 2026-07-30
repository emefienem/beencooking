import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { KYCSubmissionDetails } from "../types/adminKyc";
import { ReasonModal } from "../components/kyc/ReasonModal";
import { ApproveModal } from "../components/kyc/ApproveModal";

type ActiveModal = "approve" | "reject" | "revoke" | null;

export default function KYCDetailPage() {
  const { merchantId } = useParams<{ merchantId: string }>();

  if (!merchantId) throw new Error("Merchant ID does not exist");
  const navigate = useNavigate();

  const [data, setData] = useState<KYCSubmissionDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [actionPending, setActionPending] = useState(false);

  const load = () => {
    setLoading(true);
    api
      .getKycSubmissionDetails(merchantId)
      .then(setData)
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [merchantId]);

  const handleApprove = async (limitedLive: boolean, notes: string) => {
    setActionPending(true);
    try {
      await api.approveKyc(merchantId, limitedLive, notes);
      navigate("/admin/kyc");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionPending(false);
      setActiveModal(null);
    }
  };

  const handleReject = async (reason: string) => {
    setActionPending(true);
    try {
      await api.rejectKyc(merchantId, reason);
      navigate("/admin/kyc");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionPending(false);
      setActiveModal(null);
    }
  };

  const handleRevoke = async (reason: string) => {
    setActionPending(true);
    try {
      await api.revokeKyc(merchantId, reason);
      navigate("/admin/kyc");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionPending(false);
      setActiveModal(null);
    }
  };

  if (loading)
    return <div className="p-10 text-sm text-slate-500">Loading…</div>;
  if (!data)
    return (
      <div className="p-10 text-sm text-red-600">{error ?? "Not found"}</div>
    );

  const { submission } = data;
  const isPending = data.kycStatus === "PENDING";
  const isApproved = data.kycStatus === "APPROVED";

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            {data.businessName}
          </h1>
          <p className="text-sm text-slate-500">
            {data.businessCountry} · {data.kycStatus}
          </p>
        </div>
        <div className="flex gap-2">
          {isPending && (
            <>
              <button
                onClick={() => setActiveModal("reject")}
                className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
              >
                Reject
              </button>
              <button
                onClick={() => setActiveModal("approve")}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                Approve
              </button>
            </>
          )}
          {isApproved && (
            <button
              onClick={() => setActiveModal("revoke")}
              className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              Revoke access
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6 space-y-6">
        <DetailSection title="Business">
          <Row
            label="Registration number"
            value={submission.businessRegistrationNumber}
          />
          <Row label="Type" value={submission.businessType} />
          <Row label="Description" value={submission.businessDescription} />
          {submission.website && (
            <Row label="Website" value={submission.website} />
          )}
        </DetailSection>

        <DetailSection title="Address">
          <Row
            label="Address"
            value={`${submission.businessAddress.line1}${submission.businessAddress.line2 ? ", " + submission.businessAddress.line2 : ""}, ${submission.businessAddress.city}, ${submission.businessAddress.postalCode}, ${submission.businessAddress.country}`}
          />
        </DetailSection>

        <DetailSection title="Owner">
          <Row
            label="Name"
            value={`${submission.ownerFirstName} ${submission.ownerLastName}`}
          />
          <Row label="Email" value={submission.ownerEmail} />
          <Row label="Phone" value={submission.ownerPhone} />
          <Row
            label="Date of birth"
            value={new Date(submission.ownerDateOfBirth).toLocaleDateString()}
          />
          <Row label="ID number" value={submission.ownerIdNumber} />
        </DetailSection>

        <DetailSection title="Documents">
          <a
            href={submission.documents.identityDocument}
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            Identity document ↗
          </a>
          <a
            href={submission.documents.proofOfAddress}
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            Proof of address ↗
          </a>
          <a
            href={submission.documents.businessRegistrationCertificate}
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            Business registration certificate ↗
          </a>
        </DetailSection>

        <DetailSection title="Payout account">
          <Row
            label="Account holder"
            value={submission.bankAccount.accountHolderName}
          />
          <Row label="Bank" value={submission.bankAccount.bankName} />
          <Row
            label="Account number"
            value={submission.bankAccount.accountNumberMasked ?? "—"}
          />
        </DetailSection>

        {submission.reviewNotes && (
          <DetailSection title="Previous review notes">
            <p className="text-sm text-slate-600">{submission.reviewNotes}</p>
          </DetailSection>
        )}
      </div>

      {activeModal === "approve" && (
        <ApproveModal
          pending={actionPending}
          onCancel={() => setActiveModal(null)}
          onConfirm={handleApprove}
        />
      )}
      {activeModal === "reject" && (
        <ReasonModal
          title="Reject application"
          confirmLabel="Reject"
          confirmClass="bg-red-600 hover:bg-red-700"
          pending={actionPending}
          onCancel={() => setActiveModal(null)}
          onConfirm={handleReject}
        />
      )}
      {activeModal === "revoke" && (
        <ReasonModal
          title="Revoke live access"
          confirmLabel="Revoke"
          confirmClass="bg-red-600 hover:bg-red-700"
          pending={actionPending}
          onCancel={() => setActiveModal(null)}
          onConfirm={handleRevoke}
          warning="This immediately disables the merchant's live API keys and pauses webhooks."
        />
      )}
    </div>
  );
}

const linkClass =
  "block text-sm font-medium text-slate-900 underline underline-offset-2 hover:text-slate-600";

function DetailSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <div className="mt-3 space-y-2">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right text-slate-900">{value}</span>
    </div>
  );
}

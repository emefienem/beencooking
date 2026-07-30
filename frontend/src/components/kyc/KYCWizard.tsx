import { useState } from "react";
import type { SubmitKYCInput } from "@/types/kyc";
import { FileUploadCard } from "./FileUploadCard";
import { friendlyKYCErrors } from "@/lib/kyc-error-messages";

interface Props {
  mode: "submit" | "resubmit";
  submitting: boolean;
  serverErrors: string[];
  onSubmit: (data: SubmitKYCInput) => void;
}

const STEPS = ["Business", "Owner", "Documents", "Bank", "Review"] as const;
type Step = (typeof STEPS)[number];

const BUSINESS_TYPES = [
  "Sole Proprietorship",
  "LLC",
  "Corporation",
  "Partnership",
  "Other",
];

const EMPTY_FORM: SubmitKYCInput = {
  businessRegistrationNumber: "",
  businessType: "",
  businessAddress: { line1: "", city: "", postalCode: "", country: "" },
  ownerFirstName: "",
  ownerLastName: "",
  ownerEmail: "",
  ownerPhone: "",
  ownerDateOfBirth: "",
  ownerIdNumber: "",
  documents: {
    identityDocument: "",
    proofOfAddress: "",
    businessRegistrationCertificate: "",
  },
  bankAccount: { accountHolderName: "", accountNumber: "", bankName: "" },
  businessDescription: "",
  website: "",
};

export function KYCWizard({ mode, submitting, serverErrors, onSubmit }: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [form, setForm] = useState<SubmitKYCInput>(EMPTY_FORM);
  const step = STEPS[stepIndex];

  const set = <K extends keyof SubmitKYCInput>(
    key: K,
    value: SubmitKYCInput[K],
  ) => setForm((f) => ({ ...f, [key]: value }));
  const setAddress = (
    key: keyof SubmitKYCInput["businessAddress"],
    value: string,
  ) =>
    setForm((f) => ({
      ...f,
      businessAddress: { ...f.businessAddress, [key]: value },
    }));
  const setDocs = (key: keyof SubmitKYCInput["documents"], value: string) =>
    setForm((f) => ({ ...f, documents: { ...f.documents, [key]: value } }));
  const setBank = (key: keyof SubmitKYCInput["bankAccount"], value: string) =>
    setForm((f) => ({ ...f, bankAccount: { ...f.bankAccount, [key]: value } }));

  const stepValid = (s: Step): boolean => {
    switch (s) {
      case "Business":
        return Boolean(
          form.businessRegistrationNumber &&
          form.businessType &&
          form.businessDescription &&
          form.businessAddress.line1 &&
          form.businessAddress.city &&
          form.businessAddress.postalCode &&
          form.businessAddress.country,
        );
      case "Owner":
        return Boolean(
          form.ownerFirstName &&
          form.ownerLastName &&
          form.ownerEmail &&
          form.ownerPhone &&
          form.ownerDateOfBirth &&
          form.ownerIdNumber,
        );
      case "Documents":
        return Boolean(
          form.documents.identityDocument &&
          form.documents.proofOfAddress &&
          form.documents.businessRegistrationCertificate,
        );
      case "Bank":
        return Boolean(
          form.bankAccount.accountHolderName &&
          form.bankAccount.bankName &&
          form.bankAccount.accountNumber,
        );
      case "Review":
        return true;
    }
  };

  const canGoNext = stepValid(step);
  const friendlyServerErrors = friendlyKYCErrors(serverErrors);

  return (
    <div className="space-y-6">
      <Stepper
        steps={STEPS}
        currentIndex={stepIndex}
        onJump={(i) => i < stepIndex && setStepIndex(i)}
      />

      {friendlyServerErrors.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <ul className="list-inside list-disc space-y-1">
            {friendlyServerErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {step === "Business" && (
        <Section title="Business details">
          <Field label="Registration number">
            <Input
              value={form.businessRegistrationNumber}
              onChange={(v) => set("businessRegistrationNumber", v)}
            />
          </Field>
          <Field label="Business type">
            <select
              className={inputClass}
              value={form.businessType}
              onChange={(e) => set("businessType", e.target.value)}
            >
              <option value="" disabled>
                Select type
              </option>
              {BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Business description">
            <textarea
              className={inputClass}
              rows={3}
              value={form.businessDescription}
              onChange={(e) => set("businessDescription", e.target.value)}
            />
          </Field>
          <Field label="Website (optional)">
            <Input
              value={form.website ?? ""}
              onChange={(v) => set("website", v)}
            />
          </Field>
          <Field label="Address line 1">
            <Input
              value={form.businessAddress.line1}
              onChange={(v) => setAddress("line1", v)}
            />
          </Field>
          <Field label="Address line 2 (optional)">
            <Input
              value={form.businessAddress.line2 ?? ""}
              onChange={(v) => setAddress("line2", v)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="City">
              <Input
                value={form.businessAddress.city}
                onChange={(v) => setAddress("city", v)}
              />
            </Field>
            <Field label="Postal code">
              <Input
                value={form.businessAddress.postalCode}
                onChange={(v) => setAddress("postalCode", v)}
              />
            </Field>
          </div>
          <Field label="Country">
            <Input
              value={form.businessAddress.country}
              onChange={(v) => setAddress("country", v)}
            />
          </Field>
        </Section>
      )}

      {step === "Owner" && (
        <Section title="Business owner">
          <div className="grid grid-cols-2 gap-4">
            <Field label="First name">
              <Input
                value={form.ownerFirstName}
                onChange={(v) => set("ownerFirstName", v)}
              />
            </Field>
            <Field label="Last name">
              <Input
                value={form.ownerLastName}
                onChange={(v) => set("ownerLastName", v)}
              />
            </Field>
          </div>
          <Field label="Email">
            <Input
              type="email"
              value={form.ownerEmail}
              onChange={(v) => set("ownerEmail", v)}
            />
          </Field>
          <Field label="Phone">
            <Input
              value={form.ownerPhone}
              onChange={(v) => set("ownerPhone", v)}
            />
          </Field>
          <Field label="Date of birth">
            <Input
              type="date"
              value={form.ownerDateOfBirth}
              onChange={(v) => set("ownerDateOfBirth", v)}
            />
          </Field>
          <Field label="Government ID number">
            <Input
              value={form.ownerIdNumber}
              onChange={(v) => set("ownerIdNumber", v)}
            />
          </Field>
        </Section>
      )}

      {step === "Documents" && (
        <div className="space-y-4">
          <FileUploadCard
            title="Identity document"
            description="Passport, driver's license, or national ID"
            purpose="identity"
            value={form.documents.identityDocument}
            onUploaded={(url) => setDocs("identityDocument", url)}
          />
          <FileUploadCard
            title="Proof of address"
            description="Utility bill or bank statement, issued within the last 3 months"
            purpose="proof_of_address"
            value={form.documents.proofOfAddress}
            onUploaded={(url) => setDocs("proofOfAddress", url)}
          />
          <FileUploadCard
            title="Business registration"
            description="Certificate of incorporation or registration document"
            purpose="business_registration"
            value={form.documents.businessRegistrationCertificate}
            onUploaded={(url) =>
              setDocs("businessRegistrationCertificate", url)
            }
          />
        </div>
      )}

      {step === "Bank" && (
        <Section title="Payout bank account">
          <Field label="Account holder name">
            <Input
              value={form.bankAccount.accountHolderName}
              onChange={(v) => setBank("accountHolderName", v)}
            />
          </Field>
          <Field label="Bank name">
            <Input
              value={form.bankAccount.bankName}
              onChange={(v) => setBank("bankName", v)}
            />
          </Field>
          <Field label="Account number">
            <Input
              value={form.bankAccount.accountNumber}
              onChange={(v) => setBank("accountNumber", v)}
            />
          </Field>
        </Section>
      )}

      {step === "Review" && <ReviewStep form={form} />}

      <div className="flex justify-between pt-2">
        <button
          type="button"
          disabled={stepIndex === 0}
          onClick={() => setStepIndex((i) => i - 1)}
          className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-0"
        >
          Back
        </button>

        {step === "Review" ? (
          <button
            type="button"
            disabled={submitting}
            onClick={() => onSubmit(form)}
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting
              ? "Submitting…"
              : mode === "resubmit"
                ? "Resubmit for review"
                : "Submit for review"}
          </button>
        ) : (
          <button
            type="button"
            disabled={!canGoNext}
            onClick={() => setStepIndex((i) => i + 1)}
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            Continue →
          </button>
        )}
      </div>
    </div>
  );
}

function Stepper({
  steps,
  currentIndex,
  onJump,
}: {
  steps: readonly string[];
  currentIndex: number;
  onJump: (i: number) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      {steps.map((s, i) => {
        const done = i < currentIndex;
        const active = i === currentIndex;
        return (
          <div key={s} className="flex flex-1 items-center">
            <button
              type="button"
              disabled={!done}
              onClick={() => onJump(i)}
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-medium ${
                done
                  ? "bg-slate-900 text-white"
                  : active
                    ? "border-2 border-slate-900 text-slate-900"
                    : "border border-slate-300 text-slate-400"
              }`}
            >
              {done ? "✓" : i + 1}
            </button>
            <span
              className={`ml-2 text-xs font-medium ${active ? "text-slate-900" : "text-slate-400"}`}
            >
              {s}
            </span>
            {i < steps.length - 1 && (
              <div className="mx-3 h-px flex-1 bg-slate-200" />
            )}
          </div>
        );
      })}
    </div>
  );
}

function ReviewStep({ form }: { form: SubmitKYCInput }) {
  return (
    <div className="space-y-4">
      <Section title="Business">
        <Row
          label="Registration number"
          value={form.businessRegistrationNumber}
        />
        <Row label="Type" value={form.businessType} />
        <Row
          label="Address"
          value={`${form.businessAddress.line1}, ${form.businessAddress.city}, ${form.businessAddress.postalCode}, ${form.businessAddress.country}`}
        />
      </Section>
      <Section title="Owner">
        <Row
          label="Name"
          value={`${form.ownerFirstName} ${form.ownerLastName}`}
        />
        <Row label="Email" value={form.ownerEmail} />
      </Section>
      <Section title="Documents">
        <Row
          label="Identity document"
          value={form.documents.identityDocument ? "✓ Uploaded" : "Missing"}
        />
        <Row
          label="Proof of address"
          value={form.documents.proofOfAddress ? "✓ Uploaded" : "Missing"}
        />
        <Row
          label="Business registration"
          value={
            form.documents.businessRegistrationCertificate
              ? "✓ Uploaded"
              : "Missing"
          }
        />
      </Section>
      <Section title="Bank">
        <Row
          label="Account holder"
          value={form.bankAccount.accountHolderName}
        />
        <Row label="Bank" value={form.bankAccount.bankName} />
      </Section>
      <p className="text-xs text-slate-500">
        Review your details above. Once submitted, you won't be able to edit
        this application while it's under review.
      </p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-900">{value}</span>
    </div>
  );
}

const inputClass =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500";

function Input({
  value,
  onChange,
  type = "text",
}: {
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <input
      type={type}
      className={inputClass}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </span>
      {children}
    </label>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </div>
  );
}

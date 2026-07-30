import { uploadDocument } from "@/api/upload";
import { useRef, useState } from "react";

interface Props {
  title: string;
  description: string;
  purpose: "identity" | "proof_of_address" | "business_registration";
  value: string; // stored URL, empty if not uploaded
  onUploaded: (url: string) => void;
}

const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_SIZE_MB = 10;

export function FileUploadCard({
  title,
  description,
  purpose,
  value,
  onUploaded,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "uploading" | "error">("idle");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleFile = async (file: File) => {
    setError(null);

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError("Please upload a PDF, JPG, or PNG file.");
      setStatus("error");
      return;
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setError(`File must be under ${MAX_SIZE_MB}MB.`);
      setStatus("error");
      return;
    }

    setFileName(file.name);
    setStatus("uploading");
    try {
      const { url } = await uploadDocument(file, purpose);
      onUploaded(url);
      setStatus("idle");
    } catch (err: any) {
      setError(err.message ?? "Upload failed. Please try again.");
      setStatus("error");
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const isUploaded = Boolean(value) && status !== "uploading";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs text-slate-500">{description}</p>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition ${
          dragActive
            ? "border-slate-400 bg-slate-50"
            : isUploaded
              ? "border-emerald-300 bg-emerald-50"
              : "border-slate-300 hover:border-slate-400"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
          }}
        />

        {status === "uploading" ? (
          <p className="text-sm text-slate-500">Uploading {fileName}…</p>
        ) : isUploaded ? (
          <p className="text-sm font-medium text-emerald-700">
            ✓ {fileName ?? "Uploaded"}
          </p>
        ) : (
          <>
            <p className="text-sm font-medium text-slate-700">
              Drop file or click to browse
            </p>
            <p className="mt-1 text-xs text-slate-400">
              PDF, JPG or PNG · max {MAX_SIZE_MB}MB
            </p>
          </>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

      {isUploaded && (
        <button
          type="button"
          onClick={() => {
            onUploaded("");
            setFileName(null);
            setStatus("idle");
          }}
          className="mt-2 text-xs font-medium text-slate-500 underline underline-offset-2 hover:text-slate-700"
        >
          Replace file
        </button>
      )}
    </div>
  );
}

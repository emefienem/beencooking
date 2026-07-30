const MERCHANT_URL = import.meta.env.VITE_MERCHANT_URL;

export async function uploadDocument(
  file: File,
  purpose: "identity" | "proof_of_address" | "business_registration",
): Promise<{ url: string }> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("purpose", purpose);
  const token = localStorage.getItem("access_token");
  const res = await fetch(`${MERCHANT_URL}/v1/documents/upload`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error ?? "Upload failed");
  return body;
}

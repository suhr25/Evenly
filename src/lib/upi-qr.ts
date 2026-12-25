export const UPI_QR_ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const UPI_QR_MAX_BYTES = 5 * 1024 * 1024;

const EXTENSIONS: Record<(typeof UPI_QR_ALLOWED_TYPES)[number], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function isAllowedUpiQrType(type: string): type is (typeof UPI_QR_ALLOWED_TYPES)[number] {
  return (UPI_QR_ALLOWED_TYPES as readonly string[]).includes(type);
}

export function buildUpiQrKey(userId: string, type: (typeof UPI_QR_ALLOWED_TYPES)[number]): string {
  return `upi-qr/${userId}/${Date.now()}-${crypto.randomUUID()}.${EXTENSIONS[type]}`;
}

/** The URL a browser loads a user's QR from. The route behind it checks that
 * the viewer shares a group with the owner. `v` changes whenever the image is
 * replaced, so a cached copy of an old QR is never shown. */
export function upiQrUrl(userId: string | null | undefined, key: string | null | undefined): string | null {
  if (!userId || !key) return null;
  const version = key.split("/").pop()?.split(".")[0] ?? "1";
  return `/api/users/${encodeURIComponent(userId)}/upi-qr?v=${encodeURIComponent(version)}`;
}

import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { apiSuccess, ApiError, withErrorHandling } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { getStorageProvider } from "@/lib/storage";
import { buildUpiQrKey, isAllowedUpiQrType, UPI_QR_MAX_BYTES, upiQrUrl } from "@/lib/upi-qr";

/** Uploads (or replaces) the signed-in user's UPI QR code image. */
export const POST = withErrorHandling(async (req: NextRequest) => {
  const session = await auth();
  if (!session?.user) throw new ApiError(401, "You must be logged in.");

  if (!rateLimit(`upi-qr:${session.user.id}`, 10, 60_000)) {
    throw new ApiError(429, "Too many uploads. Please wait a minute and try again.");
  }

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "No image file provided.");
  if (!isAllowedUpiQrType(file.type)) throw new ApiError(400, "Please upload a JPEG, PNG, or WebP image.");
  if (file.size > UPI_QR_MAX_BYTES) throw new ApiError(400, "Image is too large (max 5MB).");

  const userId = session.user.id;
  const key = buildUpiQrKey(userId, file.type);
  const storage = getStorageProvider();
  await storage.upload({ buffer: Buffer.from(await file.arrayBuffer()), key, contentType: file.type });

  const previous = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { upiQrKey: true } });
  await prisma.user.update({ where: { id: userId }, data: { upiQrKey: key } });

  if (previous.upiQrKey && previous.upiQrKey !== key) {
    // Best effort: an orphaned old image is harmless, a failed upload is not.
    await storage.delete(previous.upiQrKey).catch(() => {});
  }

  return apiSuccess({ upiQrUrl: upiQrUrl(userId, key) }, 201);
});

/** Removes the signed-in user's UPI QR code. */
export const DELETE = withErrorHandling(async () => {
  const session = await auth();
  if (!session?.user) throw new ApiError(401, "You must be logged in.");

  const userId = session.user.id;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { upiQrKey: true } });
  if (user.upiQrKey) {
    await prisma.user.update({ where: { id: userId }, data: { upiQrKey: null } });
    await getStorageProvider().delete(user.upiQrKey).catch(() => {});
  }

  return apiSuccess({ upiQrUrl: null });
});

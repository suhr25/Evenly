import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { apiError } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { LocalStorageProvider } from "@/lib/storage/providers/local";

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** Serves a user's UPI QR image, only to that user and to people who share an
 * active group with them: the people who could ever need to pay them. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ userId: string }> }) {
  const session = await auth();
  if (!session?.user) return apiError(401, "You must be logged in.");

  const { userId } = await ctx.params;
  const viewerId = session.user.id;

  if (viewerId !== userId) {
    const sharedGroup = await prisma.groupMember.findFirst({
      where: {
        userId,
        isActive: true,
        group: { members: { some: { userId: viewerId, isActive: true } } },
      },
      select: { id: true },
    });
    if (!sharedGroup) return apiError(404, "Not found.");
  }

  const owner = await prisma.user.findUnique({ where: { id: userId }, select: { upiQrKey: true } });
  const key = owner?.upiQrKey;
  if (!key) return apiError(404, "Not found.");

  const storage = getStorageProvider();
  if (!(storage instanceof LocalStorageProvider)) {
    const response = NextResponse.redirect(await storage.getSignedUrl(key), 302);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  try {
    const buffer = await storage.read(key);
    const ext = key.split(".").pop() ?? "";
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
        // The URL carries a version, so a replaced QR gets a new URL.
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch {
    return apiError(404, "Not found.");
  }
}

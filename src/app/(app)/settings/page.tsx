import type { Metadata } from "next";
import { Suspense } from "react";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { ProfileForm } from "@/components/settings/profile-form";
import { GmailImportCard } from "@/components/settings/gmail-import-card";
import { UpiQrCard } from "@/components/settings/upi-qr-card";
import { upiQrUrl } from "@/lib/upi-qr";

export const metadata: Metadata = { title: "Settings | Evenly" };

export default async function SettingsPage() {
  const session = await requireSession();
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: { name: true, email: true, currency: true, phone: true, upiId: true, upiQrKey: true },
  });

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <ProfileForm user={user} />
      <UpiQrCard initialUrl={upiQrUrl(session.user.id, user.upiQrKey)} />
      <Suspense>
        <GmailImportCard />
      </Suspense>
    </div>
  );
}

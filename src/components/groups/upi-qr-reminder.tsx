"use client";

import { useState } from "react";
import Link from "next/link";
import { QrCode, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import type { GroupMemberDTO } from "@/hooks/use-groups";

const DISMISS_KEY = "evenly:upi-qr-reminder-dismissed-at";
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

function isSnoozed() {
  if (typeof window === "undefined") return false;
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < SNOOZE_MS;
  } catch {
    return false;
  }
}

/** Nudges people who haven't uploaded a UPI QR yet. Shown on a group's
 * Balances tab, where getting paid back is front of mind. */
export function UpiQrReminder({ me, currency }: { me: GroupMemberDTO | undefined; currency: string }) {
  const [hidden, setHidden] = useState(isSnoozed);

  if (!me?.userId || me.upiQrUrl || hidden) return null;

  const owedToYou = Number(me.netBalance);

  function snooze() {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Private mode: hiding it for this visit is fine.
    }
    setHidden(true);
  }

  return (
    <div className="relative flex flex-col gap-3 rounded-xl border border-primary/25 bg-brand-subtle p-4 pr-11 sm:flex-row sm:items-center sm:pr-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background text-primary">
        <QrCode className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          {owedToYou > 0
            ? `You're owed ${formatMoney(owedToYou, currency)} here. Get it back in one scan.`
            : "Get paid back in one scan"}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Add your UPI QR code to your profile. Whoever owes you can then open it right here and pay you.
        </p>
      </div>
      <div className="flex gap-2 sm:pr-8">
        <Link href="/settings#upi-qr" className={buttonVariants({ className: "h-10 flex-1 sm:h-8 sm:flex-none" })}>
          Add QR code
        </Link>
        <Button variant="ghost" className="h-10 sm:h-8" onClick={snooze}>
          Not now
        </Button>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute top-2 right-2"
        aria-label="Dismiss reminder"
        onClick={snooze}
      >
        <X aria-hidden />
      </Button>
    </div>
  );
}

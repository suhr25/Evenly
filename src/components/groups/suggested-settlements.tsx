"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, CreditCard, Loader2, MessageCircle, QrCode, Sparkles, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PayPalCheckoutDialog } from "@/components/groups/paypal-checkout-dialog";
import { UpiQrDialog } from "@/components/groups/upi-qr-dialog";
import { formatMoney } from "@/lib/money";
import { buildUpiPayLink, buildWhatsAppLink } from "@/lib/payment-links";
import { cn } from "@/lib/utils";
import { useRecordSettlement } from "@/hooks/use-settlements";
import type { SuggestedSettlement } from "@/hooks/use-groups";

interface SuggestedSettlementsProps {
  groupId: string;
  groupName: string;
  suggestions: SuggestedSettlement[];
  currency: string;
  currentMemberId: string | null;
  /** Whether the signed-in user has uploaded their own UPI QR. */
  youHaveQr: boolean;
}

/** Big, thumb-friendly on phones; compact on larger screens. */
const actionClass = "h-10 sm:h-7";
/** Looks available but explains itself instead of acting: used where an
 * action exists but isn't yours to take, so people still discover it. */
const showcaseClass = "border-dashed text-muted-foreground";

function payViaUpi(s: SuggestedSettlement, groupName: string) {
  if (!s.toUpiId) return;
  window.location.href = buildUpiPayLink({
    upiId: s.toUpiId,
    payeeName: s.toName,
    amount: s.amount,
    note: `${groupName} on Evenly`,
  });
}

function remindOnWhatsApp(s: SuggestedSettlement, groupName: string, currency: string) {
  if (!s.fromPhone) return;
  const message = `Hey ${s.fromName}, just a reminder. You owe me ${formatMoney(s.amount, currency)} for ${groupName} on Evenly. Whenever you get a chance to settle up 🙏`;
  window.open(buildWhatsAppLink(s.fromPhone, message), "_blank", "noopener,noreferrer");
}

export function SuggestedSettlements({
  groupId,
  groupName,
  suggestions,
  currency,
  currentMemberId,
  youHaveQr,
}: SuggestedSettlementsProps) {
  const router = useRouter();
  const recordSettlement = useRecordSettlement(groupId);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [paypalFor, setPaypalFor] = useState<SuggestedSettlement | null>(null);
  const [qrFor, setQrFor] = useState<SuggestedSettlement | null>(null);
  const paypalEnabled = Boolean(process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID);

  if (suggestions.length === 0) {
    return null;
  }

  async function markPaid(s: SuggestedSettlement): Promise<boolean> {
    const key = `${s.fromMemberId}:${s.toMemberId}:${s.amount}`;
    setMarkingId(key);
    try {
      await recordSettlement.mutateAsync({
        fromMemberId: s.fromMemberId,
        toMemberId: s.toMemberId,
        amount: s.amount,
        note: "Suggested settlement",
      });
      toast.success(`Marked ${s.fromName} to ${s.toName} as paid`);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record settlement");
      return false;
    } finally {
      setMarkingId(null);
    }
  }

  function openQr(s: SuggestedSettlement, youOwe: boolean, youAreOwed: boolean) {
    if (youOwe && s.toUpiQrUrl) {
      setQrFor(s);
      return;
    }
    if (youOwe) {
      toast.info(`${s.toName} hasn't added a UPI QR code yet`, {
        description: s.toUpiId
          ? "You can still use Pay via UPI."
          : "Ask them to add one in Settings so you can scan and pay.",
      });
      return;
    }
    if (youAreOwed) {
      toast.info(`This is where ${s.fromName} scans your QR to pay you`, {
        description: youHaveQr
          ? "It opens for whoever owes the money. Yours is all set."
          : "Add your UPI QR code in Settings so it shows up for them.",
        action: youHaveQr ? undefined : { label: "Add QR", onClick: () => router.push("/settings#upi-qr") },
      });
      return;
    }
    toast.info(`Only ${s.fromName} can open ${s.toName}'s QR code`, {
      description: "When you owe someone, tap Show QR to scan and pay them in seconds.",
    });
  }

  function explainUpi(s: SuggestedSettlement) {
    toast.info(`${s.toName} hasn't added a UPI ID yet`, {
      description: "Ask them to add one in Settings, or record the payment once it's done.",
    });
  }

  function explainRemind(s: SuggestedSettlement) {
    toast.info(`No phone number for ${s.fromName}`, {
      description: "Add their number to send a WhatsApp reminder.",
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Sparkles className="size-3.5 shrink-0" aria-hidden />
        The minimum number of payments to settle everyone up
      </p>
      <ul className="flex flex-col divide-y rounded-lg border">
        {suggestions.map((s) => {
          const key = `${s.fromMemberId}:${s.toMemberId}:${s.amount}`;
          const isMarking = markingId === key && recordSettlement.isPending;
          const youOwe = currentMemberId === s.fromMemberId;
          const youAreOwed = currentMemberId === s.toMemberId;
          const qrReady = youOwe && Boolean(s.toUpiQrUrl);

          return (
            <li
              key={key}
              className={cn(
                "flex flex-col gap-3 p-3 text-sm sm:flex-row sm:items-center",
                youOwe && "bg-[color-mix(in_oklch,var(--status-critical)_4%,transparent)]"
              )}
            >
              <div className="flex min-w-0 items-center gap-2 sm:flex-1">
                <span className="min-w-0 truncate font-medium">{youOwe ? "You" : s.fromName}</span>
                <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 truncate font-medium">{youAreOwed ? "You" : s.toName}</span>
                <span className="ml-auto shrink-0 text-base font-semibold tabular-nums sm:ml-2 sm:text-sm sm:font-normal">
                  {formatMoney(s.amount, currency)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end [&>*:last-child:nth-child(odd)]:col-span-2">
                {youOwe && (
                  <Button
                    variant={s.toUpiId ? "default" : "outline"}
                    size="sm"
                    className={cn(actionClass, !s.toUpiId && showcaseClass)}
                    onClick={() => (s.toUpiId ? payViaUpi(s, groupName) : explainUpi(s))}
                  >
                    <Wallet className="size-3.5" aria-hidden />
                    Pay via UPI
                  </Button>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  className={cn(actionClass, !qrReady && showcaseClass)}
                  onClick={() => openQr(s, youOwe, youAreOwed)}
                  aria-label={qrReady ? `Show ${s.toName}'s UPI QR code` : "Show QR (about this feature)"}
                >
                  <QrCode className="size-3.5" aria-hidden />
                  Show QR
                </Button>

                {youAreOwed && (
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn(actionClass, !s.fromPhone && showcaseClass)}
                    onClick={() => (s.fromPhone ? remindOnWhatsApp(s, groupName, currency) : explainRemind(s))}
                  >
                    <MessageCircle className="size-3.5" aria-hidden />
                    Remind
                  </Button>
                )}

                {youOwe && paypalEnabled && (
                  <Button variant="outline" size="sm" className={actionClass} onClick={() => setPaypalFor(s)}>
                    <CreditCard className="size-3.5" aria-hidden />
                    Pay with PayPal
                  </Button>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  className={actionClass}
                  onClick={() => markPaid(s)}
                  disabled={isMarking}
                >
                  {isMarking ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Check className="size-3.5" aria-hidden />
                  )}
                  Mark as paid
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <UpiQrDialog
        suggestion={qrFor}
        groupName={groupName}
        currency={currency}
        onOpenChange={(open) => !open && setQrFor(null)}
        onMarkPaid={markPaid}
      />
      {paypalFor && (
        <PayPalCheckoutDialog groupId={groupId} suggestion={paypalFor} onClose={() => setPaypalFor(null)} />
      )}
    </div>
  );
}

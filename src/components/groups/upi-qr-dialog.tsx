"use client";

import { useState } from "react";
import { Check, Copy, Download, Loader2, Share2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMoney } from "@/lib/money";
import { buildUpiPayLink } from "@/lib/payment-links";
import type { SuggestedSettlement } from "@/hooks/use-groups";

interface UpiQrDialogProps {
  suggestion: SuggestedSettlement | null;
  groupName: string;
  currency: string;
  onOpenChange: (open: boolean) => void;
  onMarkPaid: (s: SuggestedSettlement) => Promise<boolean>;
}

function canShareFiles() {
  return typeof navigator !== "undefined" && typeof navigator.canShare === "function";
}

export function UpiQrDialog({ suggestion, groupName, currency, onOpenChange, onMarkPaid }: UpiQrDialogProps) {
  const [saving, setSaving] = useState(false);
  const [marking, setMarking] = useState(false);
  const [copied, setCopied] = useState(false);
  const s = suggestion;

  async function saveQr() {
    if (!s?.toUpiQrUrl) return;
    setSaving(true);
    try {
      const res = await fetch(s.toUpiQrUrl);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const ext = blob.type.split("/")[1] ?? "png";
      const fileName = `${s.toName.replace(/[^\w-]+/g, "-")}-upi-qr.${ext}`;
      const file = new File([blob], fileName, { type: blob.type });

      // On phones, the share sheet is the quickest way into GPay/PhonePe or
      // the gallery; elsewhere, fall back to a plain download.
      if (canShareFiles() && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `Pay ${s.toName}` });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
        }
      }
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(objectUrl);
    } catch {
      // e.g. a storage bucket that doesn't allow cross-origin reads: open the
      // image itself, where a long-press (or right-click) saves it.
      window.open(s.toUpiQrUrl, "_blank", "noopener,noreferrer");
      toast.info("Long-press the QR to save it to your phone.");
    } finally {
      setSaving(false);
    }
  }

  async function copyUpiId() {
    if (!s?.toUpiId) return;
    try {
      await navigator.clipboard.writeText(s.toUpiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy. Long-press the UPI ID to copy it.");
    }
  }

  async function markPaid() {
    if (!s) return;
    setMarking(true);
    const ok = await onMarkPaid(s);
    setMarking(false);
    if (ok) onOpenChange(false);
  }

  const shareLabel = canShareFiles() ? "Save or share" : "Download QR";

  return (
    <Dialog open={s !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        {s && (
          <>
            <DialogHeader className="items-center text-center">
              <DialogTitle>Pay {s.toName}</DialogTitle>
              <DialogDescription>Scan with any UPI app: GPay, PhonePe, Paytm, or your bank&apos;s.</DialogDescription>
            </DialogHeader>

            <div className="flex flex-col items-center gap-3">
              <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatMoney(s.amount, currency)}</p>
              {s.toUpiQrUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- authenticated, user-uploaded image
                <img
                  src={s.toUpiQrUrl}
                  alt={`${s.toName}'s UPI QR code`}
                  className="aspect-square w-full max-w-[260px] rounded-2xl border bg-white object-contain p-3 shadow-sm"
                />
              )}
              {s.toUpiId && (
                <button
                  type="button"
                  onClick={copyUpiId}
                  className="flex min-h-10 max-w-full items-center gap-2 rounded-full border px-3 text-sm transition-colors hover:bg-muted"
                  aria-label={`Copy UPI ID ${s.toUpiId}`}
                >
                  <span className="truncate font-mono text-xs">{s.toUpiId}</span>
                  {copied ? (
                    <Check className="size-3.5 shrink-0 text-positive" aria-hidden />
                  ) : (
                    <Copy className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                </button>
              )}
              <p className="max-w-[280px] text-center text-xs text-muted-foreground">
                Paying from this phone? Save the QR, then in your UPI app tap Scan and pick it from your gallery.
                Add &ldquo;{groupName}&rdquo; as the note.
              </p>
            </div>

            <div className={s.toUpiId ? "grid grid-cols-2 gap-2" : "grid"}>
              <Button variant="outline" className="h-11 sm:h-9" onClick={saveQr} disabled={saving}>
                {saving ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : canShareFiles() ? (
                  <Share2 aria-hidden />
                ) : (
                  <Download aria-hidden />
                )}
                {shareLabel}
              </Button>
              {s.toUpiId && (
                <Button
                  variant="outline"
                  className="h-11 sm:h-9"
                  onClick={() => {
                    window.location.href = buildUpiPayLink({
                      upiId: s.toUpiId!,
                      payeeName: s.toName,
                      amount: s.amount,
                      note: `${groupName} on Evenly`,
                    });
                  }}
                >
                  <Wallet aria-hidden />
                  Open UPI app
                </Button>
              )}
            </div>

            <DialogFooter>
              <Button variant="success" className="h-11 w-full sm:h-9" onClick={markPaid} disabled={marking}>
                {marking ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
                I&apos;ve paid, mark as paid
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

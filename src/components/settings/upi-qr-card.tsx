"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImageUp, Loader2, QrCode, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UPI_QR_ALLOWED_TYPES, UPI_QR_MAX_BYTES } from "@/lib/upi-qr";

export function UpiQrCard({ initialUrl }: { initialUrl: string | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);

  function afterChange(next: string | null) {
    setUrl(next);
    queryClient.invalidateQueries({ queryKey: ["groups"] });
    router.refresh();
  }

  async function upload(file: File) {
    if (!(UPI_QR_ALLOWED_TYPES as readonly string[]).includes(file.type)) {
      toast.error("Please choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > UPI_QR_MAX_BYTES) {
      toast.error("That image is over 5MB. Try a screenshot instead.");
      return;
    }
    setBusy("upload");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/user/upi-qr", { method: "POST", body: form });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Upload failed. Please try again.");
      afterChange(body.data.upiQrUrl);
      toast.success("QR code saved. Friends who owe you can now scan it.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove() {
    setBusy("remove");
    try {
      const res = await fetch("/api/user/upi-qr", { method: "DELETE" });
      if (!res.ok) throw new Error();
      afterChange(null);
      toast.success("QR code removed");
    } catch {
      toast.error("Couldn't remove the QR code. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card id="upi-qr" className="scroll-mt-24">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <QrCode className="size-4" aria-hidden />
          UPI QR code
        </CardTitle>
        <CardDescription>
          When someone in your groups owes you, they can open this QR from the group&apos;s Balances tab and scan
          it to pay you.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <input
          ref={inputRef}
          type="file"
          accept={UPI_QR_ALLOWED_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) upload(file);
          }}
        />

        {url ? (
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            {/* eslint-disable-next-line @next/next/no-img-element -- authenticated, user-uploaded image */}
            <img
              src={url}
              alt="Your UPI QR code"
              className="size-44 shrink-0 rounded-xl border bg-white object-contain p-2"
            />
            <div className="flex w-full flex-col gap-2 sm:w-auto">
              <p className="text-sm text-muted-foreground">
                Make sure it scans in your own UPI app. If it changes, upload the new one.
              </p>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button
                  variant="outline"
                  className="h-10 sm:h-8"
                  disabled={busy !== null}
                  onClick={() => inputRef.current?.click()}
                >
                  {busy === "upload" ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
                  Replace
                </Button>
                <Button variant="destructive" className="h-10 sm:h-8" disabled={busy !== null} onClick={remove}>
                  {busy === "remove" ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
                  Remove
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition-colors hover:border-primary/50 hover:bg-muted/40 disabled:opacity-60"
          >
            {busy === "upload" ? (
              <Loader2 className="size-7 animate-spin text-muted-foreground" aria-hidden />
            ) : (
              <ImageUp className="size-7 text-muted-foreground" aria-hidden />
            )}
            <span className="text-sm font-medium">Upload your UPI QR code</span>
            <span className="max-w-xs text-xs text-muted-foreground">
              Take a screenshot of &ldquo;My QR code&rdquo; in GPay, PhonePe, Paytm, or your bank app. PNG, JPEG, or
              WebP, up to 5MB.
            </span>
          </button>
        )}
      </CardContent>
    </Card>
  );
}

import { useCallback, useRef, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PaymentIframeModal } from "@/components/PaymentIframeModal";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { kindFromToken } from "@/lib/token";

export function FastTrackCheckoutButton({ token, onPaid, className, label = "Selesaikan Pembayaran" }: {
  token: string;
  onPaid: () => void;
  className?: string;
  label?: string;
}) {
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const complete = useCallback(() => {
    setPaymentUrl(null);
    onPaid();
  }, [onPaid]);

  async function openCheckout() {
    const kind = kindFromToken(token);
    if (!kind || loading) return;
    setLoading(true);
    try {
      const { data: result, error } = await supabase.functions.invoke("lookup-pendaftar", {
        body: { token, kind },
      });
      if (error || !result?.ok || !result.data?.fast_track) throw new Error();
      if (result.data.payment_status === "paid") {
        complete();
        return;
      }
      let url = result.data.payment_url;
      if (!url) {
        const { data, error: renewError } = await supabase.functions.invoke("renew-payment-link", {
          body: { token },
        });
        if (data?.status === "paid") {
          complete();
          return;
        }
        if (renewError || !data?.payment_url) throw new Error();
        url = data.payment_url;
      }
      if (typeof url !== "string" || new URL(url).protocol !== "https:") throw new Error();
      setPaymentUrl(url);
    } catch {
      toast.error("Halaman pembayaran belum bisa dibuka. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button ref={trigger} type="button" disabled={loading} className={className} onClick={() => void openCheckout()}>
        {loading ? "Menyiapkan pembayaran…" : label}
        {loading ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={14} aria-hidden="true" />}
      </button>
      <Dialog open={paymentUrl !== null} onOpenChange={(open) => { if (!open) setPaymentUrl(null); }}>
        <DialogContent
          className="flex h-[100dvh] max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:h-[96dvh] [&>button]:hidden"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogTitle className="sr-only">Pembayaran Fast Track</DialogTitle>
          <DialogDescription className="sr-only">Status pembayaran diperiksa secara otomatis.</DialogDescription>
          {paymentUrl && (
            <PaymentIframeModal
              open
              embedded
              allowRenew
              token={token}
              paymentUrl={paymentUrl}
              onClose={() => setPaymentUrl(null)}
              onSuccess={complete}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

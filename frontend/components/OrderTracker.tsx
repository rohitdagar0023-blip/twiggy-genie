import { Ban, Bike, CheckCircle2, ChefHat, ClipboardCheck, Receipt } from "lucide-react";
import type { OrderStatus } from "@/lib/types";

const STEPS: { status: OrderStatus; label: string; icon: typeof Receipt }[] = [
  { status: "PLACED", label: "Placed", icon: Receipt },
  { status: "ACCEPTED", label: "Accepted", icon: ClipboardCheck },
  { status: "PREPARING", label: "Preparing", icon: ChefHat },
  { status: "OUT_FOR_DELIVERY", label: "On the way", icon: Bike },
  { status: "DELIVERED", label: "Delivered", icon: CheckCircle2 },
];

export function OrderTracker({ status }: { status: OrderStatus }) {
  if (status === "CANCELLED") {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800">
        <Ban className="h-6 w-6 shrink-0" />
        <div>
          <p className="text-sm font-bold">Order Cancelled</p>
          <p className="text-xs text-red-700">This order is no longer active.</p>
        </div>
      </div>
    );
  }

  const activeIdx = Math.max(
    0,
    STEPS.findIndex((s) => s.status === status),
  );

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-white p-5">
      <div className="flex justify-center">
        {status === "DELIVERED" ? (
          <img
            src="/images/states/order-success.svg"
            alt="Order delivered successfully"
            width={168}
            height={130}
            className="h-auto w-40 select-none"
          />
        ) : (
          <img
            src="/images/states/delivery-progress.svg"
            alt="Delivery progress route from kitchen to your address"
            width={360}
            height={110}
            className="h-auto w-full max-w-md select-none"
          />
        )}
      </div>
      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-5 sm:gap-2">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const reached = idx <= activeIdx;
          const current = idx === activeIdx;
          return (
            <li key={step.status} className="flex items-center gap-3 sm:flex-col sm:text-center">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                  current
                    ? "border-[var(--accent)] bg-[var(--accent)] text-white shadow-md"
                    : reached
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-stone-400"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <span
                className={`text-xs font-semibold ${
                  reached ? "text-[var(--ink)]" : "text-[var(--muted)]"
                }`}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

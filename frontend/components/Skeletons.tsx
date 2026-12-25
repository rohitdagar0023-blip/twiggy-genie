export function DishCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
    >
      <div className="aspect-[4/3] w-full animate-pulse rounded-xl bg-gradient-to-r from-[#f4ede4] via-[#fff8f0] to-[#f4ede4]" />
      <div className="mt-3 flex items-center justify-between">
        <div className="h-4 w-16 animate-pulse rounded bg-[#f1e7dc]" />
        <div className="h-4 w-10 animate-pulse rounded-full bg-[#f1e7dc]" />
      </div>
      <div className="mt-2.5 h-5 w-3/4 animate-pulse rounded bg-[#efe4d7]" />
      <div className="mt-1.5 h-3.5 w-1/2 animate-pulse rounded bg-[#f4ede4]" />
      <div className="mt-3 flex gap-2">
        <div className="h-3 w-14 animate-pulse rounded bg-[#f4ede4]" />
        <div className="h-3 w-14 animate-pulse rounded bg-[#f4ede4]" />
      </div>
      <div className="mt-4 flex justify-between border-t border-[var(--border)] pt-3">
        <div className="h-6 w-24 animate-pulse rounded-lg bg-[#f4ede4]" />
        <div className="h-7 w-24 animate-pulse rounded-xl bg-[#f1e7dc]" />
      </div>
    </div>
  );
}

export function RestaurantCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]"
    >
      <div className="aspect-[4/3] w-full animate-pulse bg-gradient-to-r from-[#f4ede4] via-[#fff8f0] to-[#f4ede4]" />
      <div className="space-y-2.5 p-4">
        <div className="flex justify-between">
          <div className="h-3.5 w-20 animate-pulse rounded bg-[#f1e7dc]" />
          <div className="h-3.5 w-10 animate-pulse rounded bg-[#f1e7dc]" />
        </div>
        <div className="h-5 w-2/3 animate-pulse rounded bg-[#efe4d7]" />
        <div className="h-3.5 w-full animate-pulse rounded bg-[#f4ede4]" />
        <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3">
          <div className="h-3 w-20 animate-pulse rounded bg-[#f4ede4]" />
          <div className="ml-auto h-3 w-16 animate-pulse rounded bg-[#f4ede4]" />
        </div>
      </div>
    </div>
  );
}

export function OrderCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-white p-5"
    >
      <div className="flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <div className="h-5 w-40 animate-pulse rounded bg-[#efe4d7]" />
          <div className="h-4 w-20 animate-pulse rounded-full bg-[#f4ede4]" />
        </div>
        <div className="h-3.5 w-3/4 animate-pulse rounded bg-[#f4ede4]" />
        <div className="h-3 w-36 animate-pulse rounded bg-[#f4ede4]" />
      </div>
      <div className="h-6 w-16 animate-pulse rounded bg-[#f1e7dc]" />
    </div>
  );
}

export function MenuSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading restaurant menu">
      <div className="h-64 w-full animate-pulse rounded-3xl bg-gradient-to-r from-[#f4ede4] via-[#fff8f0] to-[#f4ede4]" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <DishCardSkeleton key={n} />
        ))}
      </div>
    </div>
  );
}

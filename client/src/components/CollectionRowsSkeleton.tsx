import { Skeleton } from "@darthcharles/greda";

export function CollectionRowsSkeleton() {
  return (
    <>
      <Skeleton className="mb-sm h-4 w-28 rounded" />
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div key={item} className="grid gap-2xs px-sm py-sm">
            <Skeleton className="h-6 w-40 max-w-full rounded" />
            <Skeleton className="h-4 w-24 max-w-full rounded" />
          </div>
        ))}
      </div>
    </>
  );
}

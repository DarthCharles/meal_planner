import { Skeleton } from "@darthcharles/greda";

export function CollectionRowsSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-md">
      <div aria-hidden="true" className="grid gap-xs rounded-md bg-secondary p-xs">
        <Skeleton className="h-11 w-full bg-card" />
        <Skeleton className="h-11 w-4/5 bg-card" />
      </div>
      <div aria-hidden="true">
        <Skeleton className="my-sm h-5 w-1/4" />
        {[1, 2, 3, 4].map((row) => (
          <div key={row} className="border-t border-secondary py-sm">
            <Skeleton className="h-5 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}

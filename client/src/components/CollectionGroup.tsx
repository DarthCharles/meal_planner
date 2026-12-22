import type { ReactNode } from "react";

import { ItemGroup, ItemGroupHeader, Skeleton } from "@darthcharles/greda";

export function CollectionGroups({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div
      role={label ? "region" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="grid min-w-0 flex-1 gap-sm wide:gap-md"
    >
      {children}
    </div>
  );
}

export function CollectionGroup({
  id,
  title,
  count,
  pending = false,
  children,
}: {
  id?: string;
  title?: string;
  count?: number;
  pending?: boolean;
  children: ReactNode;
}) {
  const header = (
    <ItemGroupHeader
      title={pending ? "\u00a0" : title}
      count={pending ? undefined : count}
      sticky
      className="top-(--collection-toolbar-height)"
    />
  );

  return (
    <ItemGroup id={id} className="scroll-mt-(--collection-toolbar-height)">
      {pending ? (
        <div className="sticky top-(--collection-toolbar-height) z-1">
          <div className="opacity-50">{header}</div>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-md">
            <Skeleton className={count === undefined ? "h-xs w-xs" : "h-xs w-3xl"} />
            {count !== undefined && <Skeleton className="size-xs" />}
          </div>
        </div>
      ) : (
        header
      )}
      <ul role="list" className="m-0 list-none p-0">
        {children}
      </ul>
    </ItemGroup>
  );
}

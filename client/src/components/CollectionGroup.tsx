import type { ReactNode } from "react";

import { ItemGroup, ItemGroupHeader } from "@darthcharles/greda";

export function CollectionGroup({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <ItemGroup className="gap-0">
      <ItemGroupHeader
        title={<span className="font-bold">{title}</span>}
        count={count}
        className="px-0 pt-sm pb-2xs text-action uppercase tracking-wide"
      />
      <ul role="list" className="m-0 list-none p-0">
        {children}
      </ul>
    </ItemGroup>
  );
}

import type { ReactNode } from "react";

import { ItemGroup, ItemGroupHeader } from "@darthcharles/greda";

export function CollectionGroup({
  id,
  title,
  count,
  children,
}: {
  id?: string;
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <ItemGroup
      id={id}
      tabIndex={id ? -1 : undefined}
      className="scroll-mt-(--collection-toolbar-height) gap-0 focus-visible:outline-2 focus-visible:outline-ring"
    >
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

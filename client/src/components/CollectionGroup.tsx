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
    <ItemGroup id={id} className="scroll-mt-(--collection-toolbar-height)">
      <ItemGroupHeader
        title={title}
        count={count}
        sticky
        className="top-(--collection-toolbar-height)"
      />
      <ul role="list" className="m-0 list-none p-0">
        {children}
      </ul>
    </ItemGroup>
  );
}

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
    <ItemGroup>
      <ItemGroupHeader title={title} count={count} />
      <ul role="list" className="m-0 list-none p-0">
        {children}
      </ul>
    </ItemGroup>
  );
}

import type { ReactNode } from "react";

import { CollectionRow } from "./CollectionRow";

export function CollectionRowsSkeleton({
  count,
  description = false,
  marker,
  firstAction,
}: {
  count: number;
  description?: boolean;
  marker?: ReactNode;
  firstAction?: ReactNode;
}) {
  return Array.from({ length: count }, (_, row) => (
    <CollectionRow
      key={row}
      reserveDescription={description}
      marker={marker}
      action={row === 0 ? firstAction : undefined}
    />
  ));
}

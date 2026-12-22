import type { ReactNode } from "react";

import { CollectionRow } from "./CollectionRow";

export function CollectionRowsSkeleton({ count, marker }: { count: number; marker?: ReactNode }) {
  return Array.from({ length: count }, (_, row) => <CollectionRow key={row} marker={marker} />);
}

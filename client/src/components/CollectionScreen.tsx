import { type ComponentProps, type CSSProperties, type ReactNode, useState } from "react";

import { CollectionToolbar } from "./CollectionToolbar";

type CollectionScreenProps = Pick<ComponentProps<typeof CollectionToolbar>, "header" | "search"> & {
  titleId: string;
  children: ReactNode;
};

export function CollectionScreen({ titleId, header, search, children }: CollectionScreenProps) {
  const [toolbarHeight, setToolbarHeight] = useState(0);

  return (
    <section
      aria-labelledby={titleId}
      className="relative min-w-0 pb-xl"
      style={{ "--collection-toolbar-height": `${toolbarHeight}px` } as CSSProperties}
    >
      <CollectionToolbar header={header} search={search} onVisibleHeightChange={setToolbarHeight} />
      {children}
    </section>
  );
}

import type { MouseEventHandler, ReactNode } from "react";

import { Button } from "@darthcharles/greda";
import { Plus } from "@darthcharles/greda/icons";

export function CollectionHeader({
  titleId,
  title,
  count,
  actionLabel,
  onAdd,
}: {
  titleId: string;
  title: string;
  count?: ReactNode;
  actionLabel: string;
  onAdd: MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <header className="flex min-w-0 items-start justify-between gap-sm pt-2xs pb-sm tablet:gap-lg">
      <div className="min-w-0">
        <h2 id={titleId} className="m-0 text-title wrap-anywhere">
          {title}
        </h2>
        {count && (
          <p role="status" className="mt-2xs mb-0 text-caption text-muted-foreground">
            {count}
          </p>
        )}
      </div>
      <Button
        type="button"
        className="h-auto min-h-11 max-w-[50%] whitespace-normal"
        onClick={onAdd}
      >
        <Plus aria-hidden="true" className="size-4 shrink-0" />
        {actionLabel}
      </Button>
    </header>
  );
}

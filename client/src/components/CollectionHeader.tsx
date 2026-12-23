import type { MouseEventHandler, ReactNode } from "react";

import { Button } from "@darthcharles/greda";
import { Plus } from "@darthcharles/greda/icons";

import { SkeletonText } from "./SkeletonText";

export function CollectionHeader({
  titleId,
  title,
  count,
  pending = false,
  actionLabel,
  onAdd,
}: {
  titleId: string;
  title: string;
  count?: ReactNode;
  pending?: boolean;
  actionLabel: string;
  onAdd: MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <header className="flex min-w-0 items-start justify-between gap-sm pb-sm tablet:gap-lg">
      <div className="min-w-0">
        <h2 id={titleId} tabIndex={-1} className="m-0 text-title wrap-anywhere outline-none">
          {title}
        </h2>
        {pending && (
          <div className="mt-2xs">
            <SkeletonText className="w-3xl text-caption" />
          </div>
        )}
        {count && (
          <p role="status" className="mt-2xs mb-0 text-caption text-muted-foreground">
            {count}
          </p>
        )}
      </div>
      <Button type="button" className="h-auto max-w-[50%] whitespace-normal" onClick={onAdd}>
        <Plus aria-hidden="true" className="size-4 shrink-0" />
        {actionLabel}
      </Button>
    </header>
  );
}

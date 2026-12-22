import { type ReactNode, useId } from "react";

import { Item, ItemContent, ItemDescription, ItemTitle } from "@darthcharles/greda";
import { Link, type LinkProps } from "react-router";

import { SkeletonText } from "./SkeletonText";

export function CollectionRow({
  name,
  description,
  reserveDescription,
  marker,
  action,
  link,
}: {
  marker?: ReactNode;
  action?: ReactNode;
} & (
  | {
      name: string;
      description?: string;
      link: Pick<LinkProps, "to" | "state" | "preventScrollReset">;
      reserveDescription?: never;
    }
  | { name?: never; description?: never; link?: never; reserveDescription?: boolean }
)) {
  const nameId = useId();
  const descriptionId = useId();
  const markerId = useId();
  const describedBy = [description && descriptionId, marker && markerId].filter(Boolean).join(" ");

  const content = (
    <>
      <ItemContent className="min-w-0 basis-[8ch] tablet:basis-0">
        <ItemTitle id={nameId} className="block wrap-anywhere">
          {link ? name : <SkeletonText className="w-3xl" />}
        </ItemTitle>
        {description && (
          <ItemDescription id={descriptionId} className="line-clamp-none wrap-anywhere">
            {description}
          </ItemDescription>
        )}
        {reserveDescription && <SkeletonText className="w-2xl text-caption" />}
      </ItemContent>
      {marker && (
        <div id={markerId} className="flex min-w-0 max-w-[55%] flex-wrap justify-end gap-2xs">
          {marker}
        </div>
      )}
    </>
  );

  return (
    <li className="flex items-center gap-xs border-t border-secondary">
      <Item asChild size="sm" className="min-w-0 flex-1 flex-wrap text-left tablet:flex-nowrap">
        {link ? (
          <Link
            {...link}
            aria-haspopup="dialog"
            aria-labelledby={nameId}
            aria-describedby={describedBy || undefined}
          >
            {content}
          </Link>
        ) : (
          <div>{content}</div>
        )}
      </Item>
      {action}
    </li>
  );
}

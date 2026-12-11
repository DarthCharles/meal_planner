import { type ReactNode, useId } from "react";

import { Item, ItemContent, ItemDescription, ItemTitle } from "@darthcharles/greda";
import { Link, type LinkProps } from "react-router";

export function CollectionRow({
  name,
  description,
  marker,
  link,
}: {
  name: string;
  description?: string;
  marker?: ReactNode;
  link: Pick<LinkProps, "to" | "state" | "preventScrollReset">;
}) {
  const nameId = useId();
  const descriptionId = useId();
  const markerId = useId();
  const describedBy = [description && descriptionId, marker && markerId].filter(Boolean).join(" ");

  return (
    <li className="border-t border-secondary">
      <Item
        asChild
        size="sm"
        className="min-h-13 w-full min-w-0 flex-wrap gap-xs rounded-none px-0 py-xs text-left tablet:flex-nowrap"
      >
        <Link
          {...link}
          aria-haspopup="dialog"
          aria-labelledby={nameId}
          aria-describedby={describedBy || undefined}
        >
          <ItemContent className="min-w-0 basis-[8ch] tablet:basis-0">
            <ItemTitle id={nameId} className="block text-body font-medium wrap-anywhere">
              {name}
            </ItemTitle>
            {description && (
              <ItemDescription
                id={descriptionId}
                className="line-clamp-none text-caption wrap-anywhere"
              >
                {description}
              </ItemDescription>
            )}
          </ItemContent>
          {marker && (
            <div id={markerId} className="flex min-w-0 max-w-[55%] flex-wrap justify-end gap-2xs">
              {marker}
            </div>
          )}
        </Link>
      </Item>
    </li>
  );
}

import type { ComponentProps, ComponentType } from "react";

import { DateStrip, DateStripItem, Skeleton } from "@darthcharles/greda";

// Greda requires a name for navigable strips. These cells are inert and hidden.
type NavigateStripProps = Extract<ComponentProps<typeof DateStrip>, { mode: "navigate" }>;
const HiddenDateStrip = DateStrip as unknown as ComponentType<
  Omit<NavigateStripProps, "aria-label"> & { "aria-hidden": true }
>;

export function DateStripSkeleton({ dates, locale }: { dates: string[]; locale: string }) {
  return (
    <HiddenDateStrip mode="navigate" locale={locale} aria-hidden={true}>
      {dates.map((date) => (
        <div key={date} className="relative">
          <div className="invisible">
            <DateStripItem asChild date={date}>
              <span />
            </DateStripItem>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2xs">
            <Skeleton className="h-xs w-md" />
            <Skeleton className="size-md" />
          </div>
        </div>
      ))}
    </HiddenDateStrip>
  );
}

import { type ReactNode, type Ref, useState } from "react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Item,
  ItemActions,
  ItemContent,
  ItemTitle,
} from "@darthcharles/greda";
import { ChevronDown, ChevronRight } from "@darthcharles/greda/icons";
import { Link } from "react-router";

import type { MenuSummary } from "@api/types";

import { SkeletonText } from "../../components/SkeletonText";
import { useI18n } from "../../i18n";
import { formatCompactMenuDateRange, formatMenuMonth } from "./menuDates";
import type { SavedYear } from "./savedWeeks";

// Keep the user's choices when opening a week or leaving and returning to the list.
const savedFolds = new Map<string, boolean>();

export function PastWeeks({
  years,
  today,
  newestMonth,
  savedMenusKey,
}: {
  years: SavedYear[];
  today: string;
  newestMonth: string;
  savedMenusKey: string;
}) {
  const currentYear = today.slice(0, 4);

  return (
    <PastWeeksLayout>
      {years.map((year) => {
        const months = year.months.map((month) => (
          <WeekFold
            key={month.key}
            id={month.key}
            title={formatMenuMonth(month.weeks[0].week_start)}
            count={month.weeks.length}
            heading={year.key === currentYear ? "h4" : "h5"}
            initiallyOpen={month.key === newestMonth}
          >
            <WeekLinks weeks={month.weeks} savedMenusKey={savedMenusKey} />
          </WeekFold>
        ));

        return year.key === currentYear ? (
          <div key={year.key} className="space-y-xs">
            {months}
          </div>
        ) : (
          <WeekFold
            key={year.key}
            id={year.key}
            title={year.key}
            count={year.count}
            heading="h4"
            initiallyOpen={newestMonth.startsWith(year.key)}
          >
            <div className="space-y-xs ps-xs">{months}</div>
          </WeekFold>
        );
      })}
    </PastWeeksLayout>
  );
}

function PastWeeksLayout({
  children,
  pending = false,
}: {
  children: ReactNode;
  pending?: boolean;
}) {
  const { t } = useI18n();
  return (
    <section
      aria-labelledby="past-weeks-title"
      aria-hidden={pending || undefined}
      className="grid gap-xs"
    >
      <h3 id="past-weeks-title" className="m-0 text-subtitle">
        {t("menu.saved.past_weeks")}
      </h3>
      {children}
    </section>
  );
}

export function PastWeeksLoading() {
  return (
    <PastWeeksLayout pending>
      <WeekFold title={<SkeletonText className="block w-3xl" />} heading="h4" initiallyOpen>
        <WeekRows>
          {[0, 1].map((row) => (
            <li key={row}>
              <WeekRow dates={<SkeletonText className="block w-3xl" />} pending />
            </li>
          ))}
        </WeekRows>
      </WeekFold>
    </PastWeeksLayout>
  );
}

function WeekFold({
  id,
  title,
  count,
  heading: Heading,
  initiallyOpen,
  children,
}: {
  id?: string;
  title: ReactNode;
  count?: number;
  heading: "h4" | "h5";
  initiallyOpen: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [choice, setChoice] = useState(() => (id ? savedFolds.get(id) : undefined));
  const open = choice ?? initiallyOpen;
  const content = (
    <>
      <ItemContent>
        <ItemTitle>
          {typeof title === "string" ? <span className="font-semibold">{title}</span> : title}
        </ItemTitle>
      </ItemContent>
      <ItemActions>
        {count === undefined ? (
          <SkeletonText className="block w-xl text-caption" />
        ) : (
          <span className="text-caption text-muted">{t("menu.saved.week_count", { count })}</span>
        )}
        <ChevronDown
          aria-hidden="true"
          className={open ? "size-md rotate-180 text-muted" : "size-md text-muted"}
        />
      </ItemActions>
    </>
  );

  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => {
        if (id) savedFolds.set(id, next);
        setChoice(next);
      }}
    >
      <div className="border-t border-secondary">
        {id ? (
          <Heading className="m-0">
            <CollapsibleTrigger asChild>
              <Item asChild size="sm" className="w-full text-left">
                <button type="button">{content}</button>
              </Item>
            </CollapsibleTrigger>
          </Heading>
        ) : (
          <Item size="sm" className="w-full text-left">
            {content}
          </Item>
        )}
      </div>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  );
}

export function WeekLinks({
  weeks,
  savedMenusKey,
  includeYear = false,
}: {
  weeks: MenuSummary[];
  savedMenusKey: string;
  includeYear?: boolean;
}) {
  return (
    <WeekRows>
      {weeks.map((week) => (
        <li key={week.id}>
          <WeekRow
            dates={formatCompactMenuDateRange(week, includeYear)}
            menuId={week.id}
            savedMenusKey={savedMenusKey}
          />
        </li>
      ))}
    </WeekRows>
  );
}

function WeekRows({ children }: { children: ReactNode }) {
  return <ul className="m-0 list-none divide-y p-0 *:border-secondary">{children}</ul>;
}

export function WeekRow({
  dates,
  menuId,
  savedMenusKey,
  label,
  status,
  pending = false,
  linkRef,
}: {
  dates: ReactNode;
  menuId?: string;
  savedMenusKey?: string;
  label?: ReactNode;
  status?: ReactNode;
  pending?: boolean;
  linkRef?: Ref<HTMLAnchorElement>;
}) {
  const content = (
    <>
      <ItemContent>
        {label}
        <ItemTitle>{dates}</ItemTitle>
      </ItemContent>
      {(status || menuId || pending) && (
        <ItemActions>
          {status}
          {(menuId || pending) && (
            <ChevronRight aria-hidden="true" className="size-md text-muted" />
          )}
        </ItemActions>
      )}
    </>
  );

  return menuId ? (
    <Item asChild size="sm">
      <Link ref={linkRef} to={`/menus/${menuId}`} state={{ savedMenusKey }}>
        {content}
      </Link>
    </Item>
  ) : (
    <Item size="sm">{content}</Item>
  );
}

import { type ReactNode, useState } from "react";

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
  const { t } = useI18n();
  const currentYear = today.slice(0, 4);

  return (
    <section aria-labelledby="past-weeks-title" className="grid gap-xs">
      <h3 id="past-weeks-title" className="m-0 text-subtitle">
        {t("menu.saved.past_weeks")}
      </h3>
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
    </section>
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
  id: string;
  title: string;
  count: number;
  heading: "h4" | "h5";
  initiallyOpen: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [choice, setChoice] = useState(() => savedFolds.get(id));
  const open = choice ?? initiallyOpen;

  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => {
        savedFolds.set(id, next);
        setChoice(next);
      }}
    >
      <Heading className="m-0 border-t border-secondary">
        <CollapsibleTrigger asChild>
          <Item asChild size="sm" className="w-full text-left">
            <button type="button">
              <ItemContent>
                <ItemTitle>
                  <span className="font-semibold">{title}</span>
                </ItemTitle>
              </ItemContent>
              <ItemActions>
                <span className="text-caption text-muted">
                  {t("menu.saved.week_count", { count })}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={open ? "size-md rotate-180 text-muted" : "size-md text-muted"}
                />
              </ItemActions>
            </button>
          </Item>
        </CollapsibleTrigger>
      </Heading>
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
    <ul className="m-0 list-none divide-y p-0 *:border-secondary">
      {weeks.map((week) => (
        <li key={week.id}>
          <WeekRow
            dates={formatCompactMenuDateRange(week, includeYear)}
            menuId={week.id}
            savedMenusKey={savedMenusKey}
          />
        </li>
      ))}
    </ul>
  );
}

export function WeekRow({
  dates,
  menuId,
  savedMenusKey,
  label,
  status,
}: {
  dates: ReactNode;
  menuId?: string;
  savedMenusKey: string;
  label?: ReactNode;
  status?: ReactNode;
}) {
  const content = (
    <>
      <ItemContent>
        {label}
        <ItemTitle>{dates}</ItemTitle>
      </ItemContent>
      {(status || menuId) && (
        <ItemActions>
          {status}
          {menuId && <ChevronRight aria-hidden="true" className="size-md text-muted" />}
        </ItemActions>
      )}
    </>
  );

  return menuId ? (
    <Item asChild size="sm">
      <Link to={`/menus/${menuId}`} state={{ savedMenusKey }}>
        {content}
      </Link>
    </Item>
  ) : (
    <Item size="sm">{content}</Item>
  );
}

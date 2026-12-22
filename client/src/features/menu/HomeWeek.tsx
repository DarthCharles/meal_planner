import { useState } from "react";

import {
  Button,
  Card,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  DateStrip,
  DateStripItem,
} from "@darthcharles/greda";
import { ChevronDown, ChevronRight } from "@darthcharles/greda/icons";

import type { Meal, MenuDay, MenuSlot } from "@api/types";

import { SkeletonText } from "../../components/SkeletonText";
import { useI18n } from "../../i18n";
import { mealTypeCodes, mealTypeLabel } from "../meals/mealTypes";
import { useMealDialog } from "../meals/useMealDialog";
import { DateStripSkeleton } from "./DateStripSkeleton";
import { calendarDate, partitionHomeDays } from "./menuDates";

// Remember the fold across route changes for the lifetime of this page.
let pastDaysOpen = false;

type HomeDay = Pick<MenuDay, "date"> & { slots?: MenuSlot[] };

export function HomeWeek({
  days,
  pendingDates,
  today,
  locale,
}: {
  days?: MenuDay[];
  pendingDates?: string[];
  today: string;
  locale: string;
}) {
  const { t } = useI18n();
  const { openMeal } = useMealDialog();
  const [selectedDate, setSelectedDate] = useState<string>();
  const weekDays: HomeDay[] = days ?? pendingDates?.map((date) => ({ date })) ?? [];
  const { selected, past, later } = partitionHomeDays(weekDays, today, selectedDate);
  const pending = !!pendingDates;

  return (
    <>
      {pendingDates ? (
        <DateStripSkeleton dates={pendingDates} locale={locale} />
      ) : (
        <DateStrip
          aria-label={t("menu.home.choose_day")}
          locale={locale}
          value={selected?.date ?? today}
          onValueChange={setSelectedDate}
        >
          {weekDays.map(({ date }) => (
            <DateStripItem key={date} date={date} today={date === today} muted={date < today} />
          ))}
        </DateStrip>
      )}
      <SelectedDay day={selected} today={today} locale={locale} onOpen={openMeal} />
      {later.length > 0 && (
        <section aria-labelledby="later-this-week" aria-hidden={pending || undefined}>
          <h3 id="later-this-week" className="sr-only">
            {t("menu.home.later_this_week")}
          </h3>
          <CompactDays days={later} locale={locale} onOpen={openMeal} />
        </section>
      )}
      {past.length > 0 && (
        <PastDays days={past} locale={locale} onOpen={openMeal} pending={pending} />
      )}
    </>
  );
}

function SelectedDay({
  day,
  today,
  locale,
  onOpen,
}: {
  day?: HomeDay;
  today: string;
  locale: string;
  onOpen: (meal: Meal) => void;
}) {
  const { t } = useI18n();
  const dateKey = day?.date ?? today;
  const date = calendarDate(dateKey);
  const isToday = dateKey === today;
  const title = isToday
    ? t("menu.day_card.today")
    : new Intl.DateTimeFormat(locale, { weekday: "long" }).format(date);
  const dateLabel = new Intl.DateTimeFormat(locale, {
    weekday: isToday ? "long" : undefined,
    month: "long",
    day: "numeric",
  }).format(date);
  const heading = (
    <header className="wide:flex wide:flex-wrap wide:items-baseline wide:gap-md">
      <h3 id="selected-day-title" className="m-0 text-display first-letter:uppercase">
        {title}
      </h3>
      <time dateTime={dateKey} className="block text-label text-secondary first-letter:uppercase">
        {dateLabel}
      </time>
    </header>
  );

  const pending = day !== undefined && day.slots === undefined;
  return (
    <section aria-labelledby="selected-day-title" aria-hidden={pending || undefined}>
      {pending || day?.slots?.length ? (
        <Card className="border-secondary">
          <div className="px-xl pt-md pb-xs tablet:pt-lg">{heading}</div>
          <ul
            className="m-0 list-none divide-y px-md pb-xs *:border-secondary
              wide:grid wide:auto-cols-fr wide:grid-flow-col wide:divide-x wide:divide-y-0"
          >
            <HomeMealRows slots={day?.slots} onOpen={onOpen} featured />
          </ul>
        </Card>
      ) : (
        <div className="px-xl">
          {heading}
          <p className="mt-xs mb-0 text-body text-muted">{t("menu.home.nothing_planned")}</p>
        </div>
      )}
    </section>
  );
}

type DayGroupProps = { days: HomeDay[]; locale: string; onOpen: (meal: Meal) => void };

function PastDays({ days, locale, onOpen, pending }: DayGroupProps & { pending: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(pastDaysOpen);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const dayNumber = new Intl.DateTimeFormat(locale, { day: "numeric" });
  function formatDay(day: HomeDay) {
    const date = calendarDate(day.date);
    return `${weekday.format(date)} ${dayNumber.format(date)}`;
  }
  const first = formatDay(days[0]);
  const dates = days.length === 1 ? first : `${first} – ${formatDay(days[days.length - 1])}`;

  return (
    <Collapsible
      open={open}
      aria-hidden={pending || undefined}
      onOpenChange={(next) => {
        pastDaysOpen = next;
        setOpen(next);
      }}
    >
      <h3 className="m-0">
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="lg" disabled={pending} className="w-full justify-between">
            <span className="min-w-0 whitespace-normal text-left">
              {t("menu.home.past_days", { dates })}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={open ? "rotate-180 text-muted" : "text-muted"}
            />
          </Button>
        </CollapsibleTrigger>
      </h3>
      <CollapsibleContent>
        <CompactDays days={days} locale={locale} onOpen={onOpen} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function CompactDays({ days, locale, onOpen }: DayGroupProps) {
  const shortWeekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const fullDate = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const dayNumber = new Intl.DateTimeFormat(locale, { day: "numeric" });
  const { t } = useI18n();
  const columns = days.length > 4 ? 3 : days.length;
  const gridColumns = days.length > 4 ? "wide:grid-cols-3" : "wide:auto-cols-fr wide:grid-flow-col";

  return (
    <Card className={days.length === 1 ? "border-secondary wide:w-1/3" : "border-secondary"}>
      <div className={`px-xs wide:grid wide:px-md wide:py-md ${gridColumns}`}>
        {days.map((day, index) => {
          const date = calendarDate(day.date);
          const narrowDivider = index > 0 ? "max-wide:border-t" : "";
          const columnLayout = index % columns === 0 ? "wide:ps-0" : "wide:border-s wide:ps-md";
          const rowDivider = index >= columns ? "wide:border-t wide:pt-md" : "";

          return (
            <div
              key={day.date}
              className={`flex min-w-0 items-start gap-2xs border-secondary py-xs ps-lg
                wide:block wide:pe-md
                ${narrowDivider} ${columnLayout} ${rowDivider}`}
            >
              <h4 className="m-0 w-xl shrink-0 pt-xs wide:mb-2xs wide:w-auto wide:ps-md wide:pt-0">
                <time dateTime={day.date} className="block">
                  <span className="sr-only">{fullDate.format(date)}</span>
                  <span
                    aria-hidden="true"
                    className="block wide:flex wide:flex-row-reverse
                      wide:items-baseline wide:justify-end wide:gap-xs"
                  >
                    <span className="block text-caption text-muted uppercase">
                      {shortWeekday.format(date)}
                    </span>
                    <span className="block text-subtitle">{dayNumber.format(date)}</span>
                  </span>
                </time>
              </h4>
              {day.slots?.length !== 0 ? (
                <ul className="m-0 min-w-0 flex-1 list-none p-0">
                  <HomeMealRows slots={day.slots} onOpen={onOpen} />
                </ul>
              ) : (
                <p className="m-0 px-md py-xs text-caption text-muted">
                  {t("menu.home.nothing_planned")}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function HomeMealRows({
  slots,
  onOpen,
  featured = false,
}: {
  slots?: MenuSlot[];
  onOpen: (meal: Meal) => void;
  featured?: boolean;
}) {
  const rows = slots
    ? slots.map((slot) => ({ key: slot.id, type: slot.meal_type, slot }))
    : mealTypeCodes.map((type) => ({ key: type, type, slot: undefined }));

  return rows.map(({ key, type, slot }) => (
    <li key={key} className={featured ? "min-w-0" : undefined}>
      <HomeMeal type={type} slot={slot} onOpen={onOpen} featured={featured} />
    </li>
  ));
}

function HomeMeal({
  type: mealType,
  slot,
  onOpen,
  featured,
}: {
  type: string;
  slot?: MenuSlot;
  onOpen: (meal: Meal) => void;
  featured: boolean;
}) {
  const { t } = useI18n();
  const type = mealTypeLabel(mealType);
  const mismatch = t("menu.home.type_mismatch");
  const mealLayout = featured
    ? "flex-col gap-3xs"
    : "items-baseline gap-xs wide:flex-col wide:gap-3xs";
  const typeLayout = featured ? "text-label" : "w-3xl shrink-0 text-caption wide:w-auto";
  const MealText = slot ? "span" : "div";
  const content = (
    <>
      <MealText className={`flex w-full min-w-0 text-left ${mealLayout}`}>
        <span className={`text-muted ${typeLayout}`}>{type}</span>
        <MealText className="min-w-0 flex-1">
          <MealText
            className={`block wrap-anywhere ${featured ? "text-lg font-semibold" : "text-label"}`}
          >
            {slot ? slot.meal.name : <SkeletonText className="block w-3xl" />}
          </MealText>
          {slot?.meal_type_mismatch && (
            <span className="block text-caption text-muted">{mismatch}</span>
          )}
        </MealText>
      </MealText>
      {featured && <ChevronRight aria-hidden="true" className="text-muted" />}
    </>
  );

  return (
    <Button
      asChild
      variant="ghost"
      className="h-auto w-full min-w-0 justify-start whitespace-normal"
    >
      {slot ? (
        <button
          type="button"
          aria-label={t("meals.row.view_meal", { type, name: slot.meal.name })}
          aria-description={slot.meal_type_mismatch ? mismatch : undefined}
          aria-haspopup="dialog"
          onClick={({ currentTarget }) => {
            currentTarget.focus({ preventScroll: true });
            onOpen(slot.meal);
          }}
        >
          {content}
        </button>
      ) : (
        <div aria-hidden="true">{content}</div>
      )}
    </Button>
  );
}

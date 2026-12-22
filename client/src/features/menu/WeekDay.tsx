import { type ReactNode } from "react";

import { Card, Item, ItemActions, ItemContent, ItemTitle } from "@darthcharles/greda";
import { ChevronRight } from "@darthcharles/greda/icons";

import type { MealTypeCode, MenuDay } from "@api/types";

import { SkeletonText } from "../../components/SkeletonText";
import { useI18n } from "../../i18n";
import { mealTypeCodes, mealTypeLabel } from "../meals/mealTypes";
import { editSlotLabel } from "./EditMealPicker";
import { calendarDate } from "./menuDates";
import type { ScheduledSlot } from "./slots";

export function WeekDay({
  date,
  day,
  locale,
  today,
  editing = false,
  locked = false,
  onMeal,
  slotTypes = mealTypeCodes,
}: {
  date: string;
  locale: string;
  today: boolean;
} & (
  | {
      day: MenuDay;
      slotTypes?: never;
      editing: boolean;
      locked: boolean;
      onMeal: (slot: ScheduledSlot, row: HTMLButtonElement) => void;
    }
  | {
      day?: undefined;
      slotTypes?: readonly MealTypeCode[];
      editing?: never;
      locked?: never;
      onMeal?: never;
    }
)) {
  const { t } = useI18n();
  const calendarDay = calendarDate(date);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "long" }).format(calendarDay);
  const calendarLabel = new Intl.DateTimeFormat(locale, { month: "long", day: "numeric" }).format(
    calendarDay,
  );
  const titleId = `week-day-${date}`;
  const slotCount = day?.slots.length ?? slotTypes.length;

  return (
    <article
      data-week-day={day ? date : undefined}
      aria-labelledby={day ? titleId : undefined}
      aria-hidden={!day || undefined}
    >
      <Card className="border-secondary">
        <div className="px-xs py-2xs wide:flex wide:items-center wide:gap-xs">
          <header className="px-sm pt-xs wide:w-36 wide:shrink-0 wide:py-2xs">
            {day ? (
              <h3 id={titleId} className="m-0 text-subtitle">
                <time dateTime={date}>
                  <span className="inline-block first-letter:uppercase wide:block">{weekday}</span>{" "}
                  <span className="wide:block wide:text-label wide:text-secondary">
                    {calendarLabel}
                  </span>
                </time>
              </h3>
            ) : (
              <div className="text-subtitle">
                <SkeletonText className="inline-block wide:block wide:w-fit">
                  {weekday}
                </SkeletonText>{" "}
                <SkeletonText className="inline-block wide:block wide:w-fit wide:text-label">
                  {calendarLabel}
                </SkeletonText>
              </div>
            )}
            {today && <p className="m-0 text-caption text-secondary">{t("menu.day_card.today")}</p>}
          </header>
          {slotCount > 0 ? (
            <ul className="m-0 min-w-0 flex-1 list-none divide-y p-0 *:border-secondary wide:grid wide:grid-cols-3 wide:divide-y-0">
              {day && onMeal
                ? day.slots.map((slot) => {
                    const type = mealTypeLabel(slot.meal_type);
                    const label = editing
                      ? t("menu.edit.change_slot", {
                          ...editSlotLabel({ weekday: day.weekday, meal_type: slot.meal_type }),
                          name: slot.meal.name,
                        })
                      : t("meals.row.view_meal", { type, name: slot.meal.name });
                    const mismatch = slot.meal_type_mismatch
                      ? t("menu.home.type_mismatch")
                      : undefined;

                    return (
                      <WeekDayRow key={slot.id}>
                        <button
                          type="button"
                          aria-label={label}
                          aria-description={mismatch}
                          aria-haspopup="dialog"
                          aria-disabled={editing && locked ? true : undefined}
                          onClick={({ currentTarget }) => {
                            if (editing && locked) return;
                            currentTarget.focus({ preventScroll: true });
                            onMeal({ day, slot }, currentTarget);
                          }}
                        >
                          <WeekDayMeal type={type} mismatch={mismatch} editing={editing}>
                            <span className="wrap-anywhere">{slot.meal.name}</span>
                          </WeekDayMeal>
                        </button>
                      </WeekDayRow>
                    );
                  })
                : slotTypes.map((type) => (
                    <WeekDayRow key={type}>
                      <div>
                        <WeekDayMeal type={mealTypeLabel(type)}>
                          <SkeletonText className="block w-3xl" />
                        </WeekDayMeal>
                      </div>
                    </WeekDayRow>
                  ))}
            </ul>
          ) : (
            <p className="m-0 px-sm py-xs text-caption text-muted wide:px-md">
              {t("menu.home.nothing_planned")}
            </p>
          )}
        </div>
      </Card>
    </article>
  );
}

function WeekDayRow({ children }: { children: ReactNode }) {
  return (
    <li className="min-w-0">
      <Item asChild size="sm" className="w-full flex-nowrap text-left">
        {children}
      </Item>
    </li>
  );
}

function WeekDayMeal({
  type,
  mismatch,
  editing,
  children,
}: {
  type: string;
  mismatch?: string;
  editing?: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <>
      <ItemContent>
        <span className="text-caption text-muted">{type}</span>
        <ItemTitle>{children}</ItemTitle>
        {mismatch && <span className="text-caption text-muted">{mismatch}</span>}
      </ItemContent>
      <ItemActions>
        {editing ? (
          <span className="text-label text-action">{t("menu.edit.change")}</span>
        ) : (
          <ChevronRight aria-hidden="true" className="size-md text-muted" />
        )}
      </ItemActions>
    </>
  );
}

import { Card, Item, ItemActions, ItemContent, ItemTitle } from "@darthcharles/greda";
import { ChevronRight } from "@darthcharles/greda/icons";

import type { MenuDay } from "@api/types";

import { useI18n } from "../../i18n";
import { mealTypeLabel } from "../meals/mealTypes";
import { editSlotLabel } from "./EditMealPicker";
import { calendarDate } from "./menuDates";
import type { ScheduledSlot } from "./slots";

export function WeekDay({
  day,
  locale,
  today,
  editing,
  locked,
  onMeal,
}: {
  day: MenuDay;
  locale: string;
  today: boolean;
  editing: boolean;
  locked: boolean;
  onMeal: (slot: ScheduledSlot, row: HTMLButtonElement) => void;
}) {
  const { t } = useI18n();
  const date = calendarDate(day.date);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "long" }).format(date);
  const calendarLabel = new Intl.DateTimeFormat(locale, { month: "long", day: "numeric" }).format(
    date,
  );
  const titleId = `week-day-${day.date}`;

  return (
    <article data-week-day={day.date} aria-labelledby={titleId}>
      <Card className="border-secondary">
        <div className="px-xs py-2xs wide:flex wide:items-center wide:gap-xs">
          <header className="px-sm pt-xs wide:w-36 wide:shrink-0 wide:py-2xs">
            <h3 id={titleId} className="m-0 text-subtitle">
              <time dateTime={day.date}>
                <span className="inline-block first-letter:uppercase wide:block">{weekday}</span>{" "}
                <span className="wide:block wide:text-label wide:text-secondary">
                  {calendarLabel}
                </span>
              </time>
            </h3>
            {today && <p className="m-0 text-caption text-secondary">{t("menu.day_card.today")}</p>}
          </header>
          {day.slots.length ? (
            <ul className="m-0 min-w-0 flex-1 list-none divide-y p-0 *:border-secondary wide:grid wide:grid-cols-3 wide:divide-y-0">
              {day.slots.map((slot) => {
                const type = mealTypeLabel(slot.meal_type);
                const label = editing
                  ? t("menu.edit.change_slot", {
                      ...editSlotLabel({ weekday: day.weekday, meal_type: slot.meal_type }),
                      name: slot.meal.name,
                    })
                  : t("meals.row.view_meal", { type, name: slot.meal.name });
                const mismatch = slot.meal_type_mismatch ? t("menu.home.type_mismatch") : undefined;
                return (
                  <li key={slot.id} className="min-w-0">
                    <Item asChild size="sm" className="w-full flex-nowrap text-left">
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
                        <ItemContent>
                          <span className="text-caption text-muted">{type}</span>
                          <ItemTitle>
                            <span className="wrap-anywhere">{slot.meal.name}</span>
                          </ItemTitle>
                          {mismatch && <span className="text-caption text-muted">{mismatch}</span>}
                        </ItemContent>
                        <ItemActions>
                          {editing ? (
                            <span className="text-label text-action">{t("menu.edit.change")}</span>
                          ) : (
                            <ChevronRight aria-hidden="true" className="size-md text-muted" />
                          )}
                        </ItemActions>
                      </button>
                    </Item>
                  </li>
                );
              })}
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

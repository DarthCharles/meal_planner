import { useState } from "react";

import { Card } from "@darthcharles/greda";
import { addDays, intlFormat } from "date-fns";

import { mealTypeColorClassName } from "../features/meals/mealTypes";
import { formatLocale, useI18n } from "../i18n";
import { dayLabel, mealTypeCodes, weekdayNames } from "../i18n/labels";

// Today in front, tomorrow fanned out to the right behind it, and the day after to the left.
const fan = [
  { day: "day_1", shift: "0%", rotate: 0, scale: 1 },
  { day: "day_2", shift: "18%", rotate: 10, scale: 0.96 },
  { day: "day_3", shift: "-18%", rotate: -10, scale: 0.96 },
] as const;

export function SignInMenuDeck() {
  const { t } = useI18n();
  const [today] = useState(() => new Date());

  return (
    <div
      aria-hidden="true"
      className="mx-auto grid w-[calc(100%-5rem)] max-w-[16rem] pb-xl max-wide:mt-auto wide:pt-3xl wide:pb-0 wide:w-full wide:max-w-[21.25rem] wide:self-center"
    >
      {fan.map(({ day, shift, rotate, scale }, index) => {
        const date = addDays(today, index);

        return (
          <Card
            key={day}
            className={`[grid-area:1/1] origin-[50%_130%] rounded-[20px] border bg-card px-sm py-xs shadow-sm wide:px-md wide:py-sm ${index === 0 ? "border-action" : "border-secondary"}`}
            style={{ translate: shift, rotate: `${rotate}deg`, scale, zIndex: fan.length - index }}
          >
            <div className="mb-md flex flex-wrap items-baseline justify-between gap-x-sm gap-y-2xs">
              <p className="m-0 font-heading text-[23px] font-semibold">
                {dayLabel(weekdayNames[(date.getDay() + 6) % 7])}
              </p>
              <p className="m-0 flex flex-wrap items-baseline gap-x-xs text-caption text-muted-foreground">
                {index === 0 && <span className="font-medium">{t("menu.day_card.today")}</span>}
                <span>
                  {intlFormat(date, { month: "short", day: "numeric" }, { locale: formatLocale() })}
                </span>
              </p>
            </div>
            <ul className="m-0 grid list-none gap-3xs p-0">
              {mealTypeCodes.map((type) => (
                <li key={type} className="grid min-h-[57px] content-center gap-2xs px-xs py-xs">
                  <span
                    className={`w-fit rounded-[5px] px-2xs py-2xs text-caption ${mealTypeColorClassName(type)}`}
                  >
                    {t(`reference.meal_types.${type}`)}
                  </span>
                  <span className="text-body text-pretty text-foreground">
                    {t(`auth.menu_deck.${day}.${type}`)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

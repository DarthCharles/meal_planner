import { Button } from "@darthcharles/greda";
import { ShoppingBasket } from "@darthcharles/greda/icons";
import { intlFormat } from "date-fns";
import { Link } from "react-router";

import type { Meal, Menu } from "@api/types";

import { formatLocale, useI18n } from "../../i18n";
import { MealRow } from "../meals/MealRow";
import { formatMenuDateRange, localDateKey } from "./menuDates";

export function MenuHero({
  menu,
  now,
  onOpenMeal,
}: {
  menu: Menu;
  now: Date;
  onOpenMeal: (meal: Meal) => void;
}) {
  const { t } = useI18n();
  const todayDate = localDateKey(now);
  const slots = menu.days.find((day) => day.date === todayDate)?.slots ?? [];
  const dateFormat: Intl.DateTimeFormatOptions = {
    weekday: "long",
    month: "short",
    day: "numeric",
  };

  return (
    <section
      aria-labelledby="menu-hero-title"
      className="mt-xs grid gap-sm rounded-[30px] border border-secondary bg-card p-md tablet:grid-cols-[minmax(0,1fr)_auto] tablet:gap-lg tablet:p-lg"
    >
      <div className="min-w-0">
        <h2
          id="menu-hero-title"
          className="m-0 font-heading text-[28px] leading-tight font-semibold tracking-[-.03em] text-balance tablet:text-[36px]"
        >
          {t(slots.length ? "menu.hero.today" : "menu.hero.no_today")}
        </h2>
        <time dateTime={todayDate} className="mt-2xs block text-caption text-muted-foreground">
          {intlFormat(now, dateFormat, { locale: formatLocale() })}
        </time>
      </div>
      {slots.length > 0 && (
        <ul className="m-0 grid min-w-0 list-none divide-y p-0 *:border-primary/30 tablet:col-span-2 tablet:row-start-2 wide:grid-cols-3 wide:divide-x wide:divide-y-0">
          {slots.map((slot) => (
            <li key={slot.id} className="flex min-w-0 wide:px-sm wide:first:pl-0 wide:last:pr-0">
              <MealRow
                meal={slot.meal}
                mealType={slot.meal_type}
                onOpen={onOpenMeal}
                variant="hero"
              />
            </li>
          ))}
        </ul>
      )}
      <div className="grid min-w-0 justify-items-stretch gap-2xs text-center tablet:col-start-2 tablet:row-start-1 tablet:justify-self-end">
        <Button asChild variant="outline" className="h-auto min-h-11 whitespace-normal">
          <Link
            to={`/menus/${menu.id}/shopping-list`}
            state={{ from: "/" }}
            aria-describedby="shopping-week"
          >
            <ShoppingBasket aria-hidden="true" />
            {t("shopping_list.title")}
          </Link>
        </Button>
        <p id="shopping-week" className="m-0 text-caption text-muted-foreground">
          {formatMenuDateRange(menu, false)}
        </p>
      </div>
    </section>
  );
}

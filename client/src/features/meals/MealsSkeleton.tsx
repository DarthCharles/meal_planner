import { Skeleton } from "@darthcharles/greda";

import { CollectionRowsSkeleton } from "../../components/CollectionRowsSkeleton";
import { useI18n } from "../../i18n";

export function MealsSkeleton() {
  const { t } = useI18n();
  return (
    <div role="status" aria-label={t("meals.screen.loading_meals_label")} aria-busy="true">
      <span className="sr-only">{t("meals.screen.loading_meals")}</span>
      <div aria-hidden="true">
        <div className="mb-md flex flex-col gap-sm desktop:flex-row desktop:items-center">
          <Skeleton className="h-11 w-full rounded-xl desktop:flex-1" />
          <div className="flex flex-wrap gap-xs desktop:max-w-[60%] desktop:shrink-0">
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-11 w-20 rounded-md" />
            ))}
          </div>
        </div>
        <CollectionRowsSkeleton />
      </div>
    </div>
  );
}

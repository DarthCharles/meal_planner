import type { MouseEventHandler } from "react";

import { Button } from "@darthcharles/greda";

import { Notice } from "../../components/Notice";
import { SkeletonButton } from "../../components/SkeletonButton";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { MealDetails, MealDetailsSkeleton } from "./MealDetails";
import { useMealPreview } from "./queries";

export function MealDetailsContent({
  id,
  onEdit,
}: {
  id: string;
  onEdit: MouseEventHandler<HTMLButtonElement>;
}) {
  const { t } = useI18n();
  const { data: meal, isPending: loading, error, refetch, isFetching } = useMealPreview(id);
  const canEdit = Boolean(meal && !meal.archived_at);
  const actionLayout = "grow desktop:grow-0";

  return (
    <>
      <div
        role="region"
        aria-label={t("preview.meal")}
        tabIndex={0}
        className="@container -mx-2xs min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-2xs py-2xs focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {loading && <MealDetailsSkeleton />}
        {error && (
          <div className="space-y-sm pb-md">
            <Notice>
              {t("meals.details.load_meal_error")} {errorMessage(error)}
            </Notice>
            <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>
              {t("common.try_again")}
            </Button>
          </div>
        )}
        {meal && <MealDetails meal={meal} />}
      </div>
      {(loading || meal?.recipe_url || canEdit) && (
        <footer
          aria-hidden={loading || undefined}
          className="mt-sm flex shrink-0 flex-wrap justify-end gap-xs border-t border-secondary pt-sm"
        >
          {meal?.recipe_url && (
            <Button asChild variant="secondary" size="lg" className={actionLayout}>
              <a href={meal.recipe_url} target="_blank" rel="noopener noreferrer">
                {t("meals.details.open_recipe")}
              </a>
            </Button>
          )}
          {loading && (
            <SkeletonButton size="lg" className={actionLayout}>
              {t("meals.details.edit_meal")}
            </SkeletonButton>
          )}
          {canEdit && (
            <Button type="button" size="lg" className={actionLayout} onClick={onEdit}>
              {t("meals.details.edit_meal")}
            </Button>
          )}
        </footer>
      )}
    </>
  );
}

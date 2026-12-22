import type { MouseEventHandler } from "react";

import { Button } from "@darthcharles/greda";

import { Notice } from "../../components/Notice";
import { PreviewActions } from "../../components/PreviewActions";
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
        <PreviewActions loading={loading}>
          {meal?.recipe_url && (
            <Button asChild variant="secondary" size="lg">
              <a href={meal.recipe_url} target="_blank" rel="noopener noreferrer">
                {t("meals.details.open_recipe")}
              </a>
            </Button>
          )}
          {loading && <SkeletonButton size="lg">{t("meals.details.edit_meal")}</SkeletonButton>}
          {canEdit && (
            <Button type="button" size="lg" onClick={onEdit}>
              {t("meals.details.edit_meal")}
            </Button>
          )}
        </PreviewActions>
      )}
    </>
  );
}

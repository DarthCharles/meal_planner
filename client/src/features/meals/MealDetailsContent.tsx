import type { MouseEventHandler } from "react";

import { Button } from "@darthcharles/greda";

import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { MealDetails } from "./MealDetails";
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
  return (
    <>
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("meals.details.loading_meal")}
        </p>
      )}
      {error && (
        <div className="mb-md space-y-sm">
          <Notice>
            {t("meals.details.load_meal_error")} {errorMessage(error)}
          </Notice>
          <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>
            {t("meals.details.retry_meal")}
          </Button>
        </div>
      )}
      {meal && <MealDetails meal={meal} onEdit={onEdit} />}
    </>
  );
}

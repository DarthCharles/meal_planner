import { Button } from "@darthcharles/greda";

import type { MealReference } from "@api/types";

import { isApiError } from "../../api";
import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { useSharedShoppingFlow, useShoppingPreview } from "./queries";
import { ShoppingListPeopleForm } from "./ShoppingListPeopleForm";
import { ShoppingReceipt } from "./ShoppingReceipt";

export function ShoppingListContent({ menuId }: { menuId: string }) {
  const { t } = useI18n();
  const {
    list,
    readError,
    isPending,
    isFetching,
    read,
    start,
    startError,
    isStarting,
    refresh,
    refreshError,
    isRefreshing,
    checks,
    changeCheck,
    purchaseChanged,
    menuRemoved,
  } = useSharedShoppingFlow(menuId);

  if (menuRemoved) return <p role="alert">{t("shopping_list.menu_missing")}</p>;

  return (
    <div className="min-w-0">
      {isPending && !readError && <p role="status">{t("shopping_list.loading")}</p>}
      {(list || readError) && (
        <div className="mb-md flex flex-col items-start gap-xs">
          {readError && <p role="alert">{errorMessage(readError)}</p>}
          {list && readError && (
            <p className="text-caption text-muted-foreground">{t("shopping_list.stale_checks")}</p>
          )}
          <Button
            variant="outline"
            className="min-h-11"
            disabled={isFetching}
            onClick={() => void read()}
          >
            {t(readError ? "common.try_again" : "shopping_list.sync_checks")}
          </Button>
        </div>
      )}
      {purchaseChanged && (
        <p role="status" className="mb-md text-label">
          {t("shopping_list.purchase_changed")}
        </p>
      )}
      {list === null && (
        <ShoppingListPreview
          menuId={menuId}
          start={start}
          startError={startError}
          isStarting={isStarting}
          startDisabled={isFetching || !!readError}
        />
      )}
      {list && (
        <>
          {list.stale && (
            <div className="mb-md grid justify-items-start gap-xs">
              <Notice>
                <div className="min-w-0">
                  <p className="m-0 font-semibold">{t("shopping_list.stale")}</p>
                  <p className="mt-2xs mb-0">{t("shopping_list.refresh_help")}</p>
                </div>
              </Notice>
              {refreshError && <p role="alert">{errorMessage(refreshError)}</p>}
              <Button className="min-h-11" disabled={isRefreshing} onClick={() => refresh()}>
                {t(isRefreshing ? "shopping_list.refreshing" : "shopping_list.refresh")}
              </Button>
            </div>
          )}
          <ShoppingReceipt list={list} checklist={{ intents: checks, onCheck: changeCheck }} />
          <MissingRecipes meals={list.meals_without_ingredients} />
        </>
      )}
    </div>
  );
}

function ShoppingListPreview({
  menuId,
  start,
  startError,
  isStarting,
  startDisabled,
}: {
  menuId: string;
  start: () => void;
  startError: unknown;
  isStarting: boolean;
  startDisabled: boolean;
}) {
  const { t } = useI18n();
  const { data: list, isPending, error, refetch, isFetching } = useShoppingPreview(menuId, true);
  if (isApiError(error, "menu_not_found"))
    return <p role="alert">{t("shopping_list.menu_missing")}</p>;

  return (
    <>
      {isPending && !error && <p role="status">{t("shopping_list.loading")}</p>}
      {error && (
        <div className="mb-md">
          <p role="alert">{errorMessage(error)}</p>
          <Button disabled={isFetching} onClick={() => void refetch()}>
            {t("common.try_again")}
          </Button>
        </div>
      )}
      {list && (
        <>
          {isFetching && (
            <p role="status" className="mb-md text-label text-muted-foreground">
              {t("shopping_details.pending")}
            </p>
          )}
          {error && (
            <p className="mb-md text-label text-muted-foreground">
              {t("shopping_list.previous_calculation")}
            </p>
          )}
          <ShoppingListPeopleForm
            menuId={menuId}
            initialPeople={list.people_count}
            currentPeople={!isFetching && !error ? list.people_count : undefined}
            refreshing={isFetching || isStarting}
          >
            {(controls, updateAction, saving) => (
              <ShoppingReceipt
                list={list}
                adjust={{ controls, updateAction }}
                startAction={
                  <>
                    {startError && (
                      <p role="alert" className="mb-xs">
                        {errorMessage(startError)}
                      </p>
                    )}
                    <Button
                      className="min-h-11"
                      disabled={startDisabled || isStarting || saving || isFetching || !!error}
                      onClick={start}
                    >
                      {t(isStarting ? "shopping_list.starting" : "shopping_list.start")}
                    </Button>
                  </>
                }
              />
            )}
          </ShoppingListPeopleForm>
          <MissingRecipes meals={list.meals_without_ingredients} />
        </>
      )}
    </>
  );
}

function MissingRecipes({ meals }: { meals: MealReference[] }) {
  const { t } = useI18n();
  if (!meals.length) return null;
  return (
    <Notice>
      <div>
        <p className="m-0 font-semibold">{t("shopping_list.missing")}</p>
        <ul className="mt-xs mb-0 pl-lg">
          {meals.map((meal) => (
            <li key={meal.id}>{meal.name}</li>
          ))}
        </ul>
      </div>
    </Notice>
  );
}

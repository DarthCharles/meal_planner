import { useEffect } from "react";

import { Button } from "@darthcharles/greda";

import { ApiError } from "../../api";
import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { useSharedShoppingFlow, useShoppingList } from "./queries";
import { ShoppingListPeopleForm } from "./ShoppingListPeopleForm";
import { ShoppingReceipt } from "./ShoppingReceipt";

export function ShoppingListContent({ menuId }: { menuId: number }) {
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
    checks,
    changeCheck,
    purchaseChanged,
    menuRemoved,
  } = useSharedShoppingFlow(menuId);

  if (menuRemoved) return <p role="alert">{t("shopping_list.menu_missing")}</p>;

  return (
    <div className="min-w-0">
      {isPending && <p role="status">{t("shopping_list.loading")}</p>}
      {(list || readError) && (
        <div className="mb-md flex flex-col items-start gap-xs">
          {readError && <p role="alert">{readError.message}</p>}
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
          checkMenu={read}
        />
      )}
      {list && (
        <>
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
  checkMenu,
}: {
  menuId: number;
  start: () => void;
  startError: Error | null;
  isStarting: boolean;
  startDisabled: boolean;
  checkMenu: () => void;
}) {
  const { t } = useI18n();
  const { data: list, isPending, error, refetch, isFetching } = useShoppingList(menuId);
  const menuNotFound = error instanceof ApiError && error.status === 404;
  useEffect(() => {
    if (menuNotFound) checkMenu();
  }, [menuNotFound, checkMenu]);

  return (
    <>
      {isPending && <p role="status">{t("shopping_list.loading")}</p>}
      {error && (
        <div className="mb-md">
          <p role="alert">{error.message}</p>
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
                        {startError.message}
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

function MissingRecipes({ meals }: { meals: { id: number; name: string }[] }) {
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

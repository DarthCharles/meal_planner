import type { ReactNode } from "react";
import { useId } from "react";

import {
  Button,
  Checkbox,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@darthcharles/greda";
import { ChevronRight } from "@darthcharles/greda/icons";

import type { ShoppingLine, ShoppingList, ShoppingListItem, ShoppingListPreview } from "@api/types";

import { formatList, formatLocale, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { formatAmount } from "../meals/quantity";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";
import { formatMenuDateRange } from "./menuDates";
import type { CheckIntent } from "./queries";
import { groupShoppingLines } from "./shoppingGroups";

function isSaved(item: ShoppingLine | ShoppingListItem): item is ShoppingListItem {
  return "id" in item;
}

export function ShoppingReceipt({
  list,
  adjust,
  startAction,
  checklist,
}: {
  list: ShoppingListPreview | ShoppingList;
  adjust?: { controls: ReactNode; updateAction: ReactNode };
  startAction?: ReactNode;
  checklist?: {
    intents: ReadonlyMap<string, CheckIntent>;
    onCheck: (item: ShoppingListItem, checked: boolean) => void;
  };
}) {
  const { t } = useI18n();
  const { preview } = useWorkspaceNavigation();
  const items: (ShoppingLine | ShoppingListItem)[] = list.items;
  function isChecked(item: ShoppingListItem) {
    const intent = checklist?.intents.get(item.id);
    return intent?.phase === "pending" ? intent.checked : item.checked_at !== null;
  }
  const checkedCount = items.filter((item) => isSaved(item) && isChecked(item)).length;
  const groups = groupShoppingLines(list.categories, items, formatLocale());

  return (
    <ReceiptPaper label={t("shopping_list.receipt")}>
      <header className="border-b border-dashed border-primary pb-md text-center">
        <p className="mt-0 mb-xs text-xl font-bold tracking-[.18em]">COMAL</p>
        <p className="m-0 text-muted-foreground">{formatMenuDateRange(list)}</p>
        <p className="mt-2xs mb-0">{t("shopping_list.people", { count: list.people_count })}</p>
        {adjust && (
          <Collapsible className="mt-xs font-sans">
            <CollapsibleTrigger className="group inline-flex min-h-11 cursor-pointer items-center gap-2xs px-sm text-sm font-semibold text-primary underline-offset-4 hover:underline">
              <ChevronRight
                aria-hidden="true"
                className="size-4 shrink-0 group-data-[state=open]:rotate-90"
              />
              {t("shopping_list.adjust")}
            </CollapsibleTrigger>
            <CollapsibleContent forceMount className="data-[state=closed]:hidden">
              {adjust.controls}
              <div className="mt-xs flex justify-center">{adjust.updateAction}</div>
            </CollapsibleContent>
          </Collapsible>
        )}
        {startAction && <div className="mt-sm font-sans">{startAction}</div>}
      </header>
      {checklist && !!items.length && (
        <div className="sticky top-0 z-[1] border-b border-dashed border-primary bg-card py-sm">
          <p role="status" className="m-0 text-center font-bold tabular-nums">
            {t("shopping_list.checked", { checked: checkedCount, count: items.length })}
          </p>
        </div>
      )}
      {!items.length && (
        <p className="my-lg text-center text-muted-foreground">{t("shopping_list.empty")}</p>
      )}
      <div className="mt-lg columns-1 gap-xl desktop:columns-2 min-[1100px]:columns-3">
        {groups.map(({ code, items }) => (
          <section
            key={code}
            aria-labelledby={`category-${code}`}
            className="mb-xl min-w-0 break-inside-avoid-column"
          >
            <h3
              id={`category-${code}`}
              className="mb-2xs border-b border-dashed border-primary pb-xs text-xs font-bold uppercase tracking-wide"
            >
              {t(`reference.shopping_categories.${code}`)}
            </h3>
            <div
              aria-hidden="true"
              className="mt-sm flex justify-between gap-sm text-[10px] uppercase tracking-widest text-muted-foreground"
            >
              <span>{t("shopping_list.ingredient")}</span>
              {items.some((item) => item.quantity !== null) && (
                <span>{t("shopping_list.amount")}</span>
              )}
            </div>
            <ul className="m-0 list-none p-0">
              {items.map((item) => {
                const saved = isSaved(item) ? item : undefined;
                const intent = saved && checklist?.intents.get(saved.id);
                const checked = saved ? isChecked(saved) : false;
                const quantity =
                  item.quantity !== null && item.unit !== null
                    ? formatAmount(item.quantity, item.unit, item.package_name)
                    : null;
                return (
                  <li key={saved?.id ?? item.ingredient_id ?? item.name}>
                    <div className="flex min-h-14 min-w-0 items-start gap-2xs">
                      {saved && checklist && (
                        <label
                          className={`flex min-h-14 w-11 shrink-0 items-start justify-center pt-md ${intent ? "" : "cursor-pointer"}`}
                        >
                          <Checkbox
                            className="shrink-0"
                            aria-label={quantity ? `${item.name}, ${quantity}` : item.name}
                            checked={checked}
                            aria-disabled={!!intent}
                            onCheckedChange={(value) => {
                              if (!intent) checklist.onCheck(saved, value === true);
                            }}
                          />
                        </label>
                      )}
                      <span
                        className={`min-w-0 flex-1 py-md ${checked ? "text-muted-foreground" : ""}`}
                      >
                        <span className="flex min-w-0 items-baseline gap-xs">
                          {item.ingredient_id ? (
                            <Button
                              type="button"
                              variant="link"
                              className={`h-auto min-w-0 whitespace-normal break-words px-0 py-0 text-left font-mono text-sm font-normal text-inherit ${checked ? "line-through" : ""}`}
                              onClick={() =>
                                preview({ ingredient: item.ingredient_id!, name: item.name })
                              }
                            >
                              {item.name}
                            </Button>
                          ) : (
                            <span
                              className={`min-w-0 break-words ${checked ? "line-through" : ""}`}
                            >
                              {item.name}
                            </span>
                          )}
                          <span
                            aria-hidden="true"
                            className="min-w-2 flex-1 border-b border-dashed border-primary"
                          />
                          {quantity && (
                            <span
                              className={`max-w-[45%] shrink-0 break-words text-right tabular-nums ${checked ? "line-through" : ""}`}
                            >
                              {item.status === "approximate" && (
                                <abbr
                                  title={t("shopping_list.approximate")}
                                  className="no-underline"
                                >
                                  ≈{" "}
                                </abbr>
                              )}
                              {quantity}
                            </span>
                          )}
                        </span>
                        <LineNotes item={item} checked={checked} />
                        {saved && checklist && intent?.phase === "failed" && (
                          <span className="mt-xs flex flex-wrap items-baseline gap-x-xs font-sans">
                            <span role="alert" className="text-caption text-destructive">
                              {errorMessage(intent.error, "shopping_list.check_unsaved")}
                            </span>
                            <Button
                              type="button"
                              variant="link"
                              className="min-h-11 px-0"
                              aria-label={t("shopping_list.retry_check", { name: item.name })}
                              onClick={() => checklist.onCheck(saved, intent.checked)}
                            >
                              {t("common.try_again")}
                            </Button>
                          </span>
                        )}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <footer className="mt-lg border-t border-dashed border-primary pt-md text-center text-muted-foreground">
        <p className="m-0 text-xs">
          {t(checklist ? "shopping_list.checklist_help" : "shopping_list.live")}
        </p>
      </footer>
    </ReceiptPaper>
  );
}

/** Notes under a line: what could not be converted, and what a saved item remembers. */
function LineNotes({ item, checked }: { item: ShoppingLine | ShoppingListItem; checked: boolean }) {
  const { t } = useI18n();
  const notes: string[] = [];
  if (item.leftovers.length) {
    notes.push(
      t("shopping_list.leftovers", {
        amounts: formatList(item.leftovers.map((left) => formatAmount(left.quantity, left.unit))),
      }),
    );
    if (item.missing_equivalence)
      notes.push(t(`reference.missing_equivalence.${item.missing_equivalence}`));
  }
  if (isSaved(item)) {
    if (!item.in_menu) notes.push(t("shopping_list.not_in_menu"));
    if (!checked && item.checked_quantity !== null && item.checked_unit !== null)
      notes.push(
        t("shopping_list.bought", {
          amount: formatAmount(item.checked_quantity, item.checked_unit, item.package_name),
        }),
      );
  }
  if (!notes.length) return null;
  return (
    <span className="mt-2xs grid gap-3xs font-sans text-caption text-muted-foreground">
      {notes.map((note) => (
        <span key={note}>{note}</span>
      ))}
    </span>
  );
}

function ReceiptPaper({ children, label }: { children: ReactNode; label: string }) {
  const tearId = useId();
  return (
    <section
      aria-label={label}
      className="relative mx-auto mb-xl w-full min-w-0 bg-card px-md pt-md pb-lg font-mono text-sm leading-relaxed shadow-md tablet:px-lg"
    >
      {children}
      <svg aria-hidden="true" className="absolute top-full left-0 h-3 w-full text-card">
        <defs>
          <pattern id={tearId} width="20" height="12" patternUnits="userSpaceOnUse">
            <path fill="currentColor" d="M0 0H20V2L10 12 0 2Z" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${tearId})`} />
      </svg>
    </section>
  );
}

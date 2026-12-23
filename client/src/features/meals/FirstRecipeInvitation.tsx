import type { ReactNode } from "react";

import { Button } from "@darthcharles/greda";

import { FlowerArt } from "../../components/FlowerArt";
import { useI18n } from "../../i18n";
import { useMealDialog } from "./useMealDialog";

/**
 * What a household with no recipes sees in place of a screen's content. It fills the
 * page: on a phone the button sits where the editors' action bar puts its buttons.
 */
export function FirstRecipeInvitation({
  titleAs: Title,
  children,
}: {
  titleAs: "h2" | "h3";
  /** Another way on, above the button. */
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const { openCreateMeal } = useMealDialog();
  return (
    <div
      data-page-footer
      className="flex grow flex-col pb-[env(safe-area-inset-bottom)] text-center tablet:justify-center tablet:pb-2xl"
    >
      <div className="mx-auto flex w-full max-w-[24rem] grow flex-col items-center justify-center tablet:grow-0">
        <FlowerArt petals="terracotta" className="size-[112px]" />
        <Title className="mt-lg mb-0 text-title text-balance">
          {t("meals.first_recipe.title")}
        </Title>
        <p className="mt-xs mb-0 text-body text-pretty text-secondary">
          {t("meals.first_recipe.text")}
        </p>
      </div>
      {children && <div className="flex justify-center pt-md">{children}</div>}
      <div className="flex justify-center pt-md pb-xl tablet:pt-lg tablet:pb-0">
        <Button
          size="lg"
          className="w-full tablet:w-auto"
          onClick={({ currentTarget }) => openCreateMeal(currentTarget)}
        >
          {t("meals.first_recipe.add")}
        </Button>
      </div>
    </div>
  );
}

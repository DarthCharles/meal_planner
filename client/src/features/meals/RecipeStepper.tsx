import { type ComponentPropsWithoutRef, forwardRef } from "react";

import { Button, Input } from "@darthcharles/greda";
import { Minus, Plus } from "@darthcharles/greda/icons";

import { useI18n } from "../../i18n";

type RecipeStepperProps = ComponentPropsWithoutRef<typeof Input> & {
  fieldName: string;
  stepDown?: () => void;
  stepUp?: () => void;
};

export const RecipeStepper = forwardRef<HTMLInputElement, RecipeStepperProps>(
  function RecipeStepper({ fieldName, stepDown, stepUp, ...input }, ref) {
    const { t } = useI18n();
    return (
      <div className="grid w-full min-w-0 max-w-40 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2xs">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={t("meals.form.decrease", { field: fieldName })}
          disabled={!stepDown}
          onClick={stepDown}
        >
          <Minus aria-hidden="true" />
        </Button>
        <Input {...input} ref={ref} textAlign="center" numeric />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={t("meals.form.increase", { field: fieldName })}
          disabled={!stepUp}
          onClick={stepUp}
        >
          <Plus aria-hidden="true" />
        </Button>
      </div>
    );
  },
);

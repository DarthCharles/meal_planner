import { Button } from "@darthcharles/greda";
import { ArrowLeftRight } from "@darthcharles/greda/icons";

import type { Meal, ScheduledMeal } from "../../types";
import { MealRow } from "../meals/MealRow";

export function ScheduledMealRow({
  meal,
  onOpen,
  edit,
}: {
  meal: ScheduledMeal;
  onOpen: (meal: Meal) => void;
  edit?: { label: string; disabled: boolean; open: (button: HTMLButtonElement) => void };
}) {
  return (
    <div className="flex min-w-0 items-center rounded-xl">
      <MealRow
        meal={meal}
        onOpen={onOpen}
        showChevron={!edit}
        className="min-h-[57px] flex-1 tablet:min-h-[67px]"
      />
      {edit && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 p-0 aria-disabled:opacity-50 [&_svg]:size-5"
          aria-label={edit.label}
          title={edit.label}
          aria-haspopup="dialog"
          aria-disabled={edit.disabled}
          tabIndex={edit.disabled ? -1 : undefined}
          onClick={(event) => {
            if (!edit.disabled) edit.open(event.currentTarget);
          }}
        >
          <ArrowLeftRight aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

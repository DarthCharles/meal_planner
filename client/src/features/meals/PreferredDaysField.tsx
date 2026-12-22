import { Button, ToggleGroup, ToggleGroupItem } from "@darthcharles/greda";

import type { WeekdayName } from "@api/types";

import { useI18n } from "../../i18n";
import { dayLabel, weekdays } from "./preferredDays";

export function PreferredDaysField({
  value,
  onChange,
  error,
}: {
  value: WeekdayName[];
  onChange: (days: WeekdayName[]) => void;
  error?: string;
}) {
  const { t } = useI18n();
  return (
    <fieldset aria-labelledby="preferred-days-label" className="grid min-w-0 gap-xs text-label">
      <div className="flex flex-wrap items-center justify-between gap-x-sm gap-y-2xs">
        <span id="preferred-days-label">{t("meals.preferred_days.preferred_days")}</span>
        <Button type="button" variant="link" disabled={!value.length} onClick={() => onChange([])}>
          {t("meals.preferred_days.clear_all")}
        </Button>
      </div>
      <p id="preferred-days-help" className="m-0 text-caption text-muted-foreground">
        {t("meals.preferred_days.preferred_days_help")}
      </p>
      <ToggleGroup
        type="multiple"
        variant="outline"
        size="sm"
        value={value}
        onValueChange={(selected) => onChange(weekdays.filter((day) => selected.includes(day)))}
        aria-describedby={
          error ? "preferred-days-help preferred-days-error" : "preferred-days-help"
        }
      >
        {weekdays.map((day) => (
          <ToggleGroupItem key={day} value={day}>
            {dayLabel(day)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {error && (
        <p id="preferred-days-error" role="alert" className="m-0 text-caption text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}

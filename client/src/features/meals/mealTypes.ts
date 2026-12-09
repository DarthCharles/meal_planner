export { mealTypeCodes, mealTypeLabel } from "../../i18n/labels";

export function mealTypeColorClassName(type: string): string {
  switch (type) {
    case "breakfast":
      return "surface-tertiary text-secondary";
    case "lunch":
      return "surface-secondary text-secondary";
    case "dinner":
      return "bg-foreground text-background";
    default:
      return "surface-primary text-secondary";
  }
}

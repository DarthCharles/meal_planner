import { IndexRail, IndexRailItem } from "@darthcharles/greda";

import { useI18n } from "../../i18n";

export function recipeGroupId(letter: string) {
  return `recipes-${letter === "#" ? "other" : letter.toLowerCase()}`;
}

export function LetterRail({ letters, pending = false }: { letters: string[]; pending?: boolean }) {
  const { t } = useI18n();
  if (letters.length < 2) return null;

  return (
    <IndexRail
      aria-hidden={pending || undefined}
      aria-label={t("meals.screen.recipes_by_letter")}
      className="sticky top-(--collection-toolbar-height)"
    >
      {letters.map((letter) => (
        <IndexRailItem
          key={letter}
          disabled={pending}
          href={`#${recipeGroupId(letter)}`}
          label={letter === "#" ? t("meals.screen.other_recipes") : undefined}
        >
          {pending ? "–" : letter}
        </IndexRailItem>
      ))}
    </IndexRail>
  );
}

import { useI18n } from "../i18n";

const languages = [
  { code: "es", name: "Español" },
  { code: "en", name: "English" },
] as const;

/** Plain words that read as links, but act in place, so they are buttons. */
export const textButtonClass =
  "flex min-h-[44px] min-w-[44px] items-center justify-center rounded-sm px-sm text-label text-secondary decoration-2 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function LanguageLinks({ className }: { className: string }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div role="group" aria-label={t("app_header.language")} className={`flex gap-2xs ${className}`}>
      {languages.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-label={name}
          aria-pressed={locale === code}
          className={`${textButtonClass} uppercase aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:underline`}
          onClick={() => setLocale(code)}
        >
          {code}
        </button>
      ))}
    </div>
  );
}

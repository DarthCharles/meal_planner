import { Button } from "@darthcharles/greda";

import { Notice } from "../../components/Notice";
import { type TranslationKey, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";

export function SavedLoadError({
  error,
  message,
  fetching,
  retry,
}: {
  error: unknown;
  message: TranslationKey;
  fetching: boolean;
  retry: () => void;
}) {
  const { t } = useI18n();

  return (
    <div className="space-y-xs">
      <Notice>{errorMessage(error, message)}</Notice>
      <Button size="lg" variant="outline" loading={fetching} onClick={retry}>
        {t(fetching ? "menu.screen.retrying" : "common.try_again")}
      </Button>
    </div>
  );
}

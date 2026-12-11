import { Button } from "@darthcharles/greda";

import { Notice } from "./Notice";

export function CollectionError({
  message,
  retryLabel,
  retrying,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="mb-md grid justify-items-start gap-xs">
      <Notice>{message}</Notice>
      <Button variant="outline" className="min-h-11" disabled={retrying} onClick={onRetry}>
        {retryLabel}
      </Button>
    </div>
  );
}

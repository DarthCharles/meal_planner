import type { MouseEventHandler } from "react";

import { Button } from "@darthcharles/greda";

export function CollectionEmpty({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: { label: string; run: MouseEventHandler<HTMLButtonElement> };
}) {
  return (
    <div className="border-t border-secondary py-lg">
      <h3 className="m-0 text-title wrap-anywhere">{title}</h3>
      {description && <p className="mt-xs mb-0 text-body text-muted-foreground">{description}</p>}
      {action && (
        <Button type="button" variant="outline" className="mt-sm min-h-11" onClick={action.run}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

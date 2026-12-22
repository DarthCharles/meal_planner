import type { ReactNode } from "react";
import { useId } from "react";

import { Label } from "@darthcharles/greda";

import { FieldError } from "./SelectField";

export function TextField({
  label,
  description,
  error,
  children,
}: {
  label: string;
  description?: string;
  error?: string;
  children: (describedBy: string | undefined) => ReactNode;
}) {
  const id = useId();
  const descriptionId = `${id}-description`;
  const describedBy = [error && id, description && descriptionId].filter(Boolean).join(" ");
  return (
    <div className="grid min-w-0 content-start gap-xs">
      <Label className="grid min-w-0 gap-xs">
        {label}
        {children(describedBy || undefined)}
      </Label>
      {description && (
        <p id={descriptionId} className="m-0 text-caption text-muted-foreground">
          {description}
        </p>
      )}
      <FieldError id={id} message={error} />
    </div>
  );
}

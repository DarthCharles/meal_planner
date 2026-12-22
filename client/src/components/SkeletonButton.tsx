import { type ComponentProps, type ReactNode } from "react";

import { Button, Skeleton } from "@darthcharles/greda";

export function SkeletonButton({
  children,
  className,
  size,
  variant,
}: Pick<ComponentProps<typeof Button>, "className" | "size" | "variant"> & {
  children: ReactNode;
}) {
  return (
    <Button asChild className={className} size={size} variant={variant}>
      <div aria-hidden="true" className="invisible relative">
        {children}
        <Skeleton className="visible absolute inset-0" />
      </div>
    </Button>
  );
}

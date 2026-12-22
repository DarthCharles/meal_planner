import { Skeleton } from "@darthcharles/greda";

// Invisible text keeps the line box and wrapping in the surrounding typography.
export function SkeletonText({
  children = "\u00a0",
  className = "",
}: {
  children?: string;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={`relative max-w-full ${className}`}>
      <span className="invisible">{children}</span>
      <Skeleton className="absolute inset-x-0 inset-y-1/4" />
    </div>
  );
}

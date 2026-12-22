import type { ReactNode } from "react";

export function ResponsiveActions({
  children,
  feedback,
}: {
  children: ReactNode;
  feedback?: ReactNode;
}) {
  return (
    <div className="grid gap-xs desktop:flex desktop:flex-wrap desktop:items-center desktop:justify-end">
      {feedback}
      <div
        data-slot="responsive-actions"
        className="grid grid-flow-col auto-cols-fr gap-xs desktop:auto-cols-auto desktop:justify-end"
      >
        {children}
      </div>
    </div>
  );
}

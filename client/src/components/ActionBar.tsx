import { forwardRef, type ReactNode } from "react";

export const ActionBar = forwardRef<HTMLDivElement, { children: ReactNode; pageFooter?: boolean }>(
  function ActionBar({ children, pageFooter = true }, ref) {
    return (
      <div
        ref={ref}
        data-slot="action-bar"
        data-page-footer={pageFooter || undefined}
        className={`sticky bottom-0 z-10 -mx-md border-t border-secondary bg-background pb-[env(safe-area-inset-bottom)] tablet:-mx-lg wide:-mx-2xl [@media(max-height:420px)]:static ${pageFooter ? "mt-auto" : ""}`}
      >
        <div className="page-shell pt-md pb-xl">{children}</div>
      </div>
    );
  },
);

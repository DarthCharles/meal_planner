import { forwardRef, type ReactNode } from "react";

export const ActionBar = forwardRef<
  HTMLDivElement,
  {
    children: ReactNode;
    pageFooter?: boolean;
    /** From `wide`, the actions follow the content instead of staying in a bottom bar. */
    inlineFromWide?: boolean;
  }
>(function ActionBar({ children, pageFooter = true, inlineFromWide }, ref) {
  return (
    <div
      ref={ref}
      data-slot="action-bar"
      data-page-footer={pageFooter || undefined}
      className={`sticky bottom-0 z-10 -mx-md border-t border-secondary bg-background pb-[env(safe-area-inset-bottom)] tablet:-mx-lg [@media(max-height:420px)]:static ${inlineFromWide ? "wide:static wide:mx-0 wide:border-t-0" : "wide:-mx-2xl"} ${pageFooter ? "mt-auto" : ""} ${inlineFromWide ? "wide:mt-0" : ""}`}
    >
      <div className="page-shell pt-md pb-xl">{children}</div>
    </div>
  );
});

import type { ReactNode } from "react";

import { ResponsiveActions } from "./ResponsiveActions";

export function PreviewActions({
  children,
  feedback,
  loading,
}: {
  children: ReactNode;
  feedback?: ReactNode;
  loading?: boolean;
}) {
  return (
    <footer
      aria-hidden={loading || undefined}
      className="mt-sm shrink-0 border-t border-secondary pt-sm"
    >
      <ResponsiveActions feedback={feedback}>{children}</ResponsiveActions>
    </footer>
  );
}

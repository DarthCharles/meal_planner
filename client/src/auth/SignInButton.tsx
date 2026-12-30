import type { PropsWithChildren } from "react";

import { Button } from "@darthcharles/greda";
import { LoaderCircle } from "@darthcharles/greda/icons";

/** The one action of a signed-out screen, which leaves for Auth0. */
export function SignInButton({
  children,
  disabled,
  loading,
  onClick,
}: PropsWithChildren<{ disabled?: boolean; loading: boolean; onClick: () => void }>) {
  return (
    <Button size="lg" className="w-full" loading={loading} disabled={disabled} onClick={onClick}>
      {loading && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
      {children}
    </Button>
  );
}

import type { PropsWithChildren, ReactNode } from "react";

import { Button } from "@darthcharles/greda";
import { LoaderCircle } from "@darthcharles/greda/icons";

import { BrandMark } from "../components/BrandMark";

export const signInCardWidth = "w-full max-w-[19rem] wide:max-w-[21.25rem]";

type SignInLayoutProps = PropsWithChildren<{
  variant: "welcome" | "returning" | "no-account";
  controls?: ReactNode;
  artifact?: ReactNode;
}>;

export function SignInLayout({ variant, controls, artifact, children }: SignInLayoutProps) {
  const compact = variant !== "welcome";
  const BrandName = variant === "no-account" ? "span" : "h1";

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-[28rem] flex-col overflow-x-clip bg-background pb-[clamp(1.5rem,4.75svh,2.5rem)] wide:relative wide:grid wide:max-w-none wide:grid-cols-2 wide:p-md">
      <div
        className={`wide:grid wide:grid-rows-[2.75rem_1fr_2.75rem] wide:rounded-[30px] wide:surface-secondary wide:p-2xl ${compact ? "px-lg pt-[clamp(1.5rem,6svh,3.25rem)]" : "contents"}`}
      >
        <header
          className={`flex items-center justify-between gap-sm ${compact ? "" : "max-wide:mb-xl max-wide:px-lg max-wide:pt-[clamp(1.5rem,6svh,3.25rem)]"}`}
        >
          <div className="flex items-center gap-xs text-action">
            <BrandMark />
            <BrandName className="m-0 text-title">Comal</BrandName>
          </div>
          {controls}
        </header>
        {artifact}
      </div>
      <div className="contents wide:grid wide:place-items-center wide:px-2xl wide:py-[6rem]">
        <div className="contents wide:block wide:w-full wide:max-w-[25rem]">{children}</div>
      </div>
    </main>
  );
}

export function SignInHeadline({
  as: Headline = "p",
  className,
  children,
}: PropsWithChildren<{ as?: "h1" | "p"; className: string }>) {
  return (
    <Headline
      className={`mb-0 font-heading text-balance text-[1.5rem] leading-tight wide:mx-0 wide:mt-0 wide:max-w-none wide:text-left wide:text-[2.125rem] wide:font-semibold ${className}`}
    >
      {children}
    </Headline>
  );
}

export function SignInActions({ children }: PropsWithChildren) {
  return (
    <div className="mt-auto grid content-start gap-xs px-lg pt-md wide:mt-0 wide:gap-sm wide:px-0 wide:pt-0">
      {children}
    </div>
  );
}

export function SignInButton({
  children,
  disabled,
  loading,
  onClick,
}: PropsWithChildren<{ disabled?: boolean; loading: boolean; onClick?: () => void }>) {
  return (
    <Button
      size="lg"
      className="min-h-[3.25rem] w-full text-body font-semibold"
      loading={loading}
      disabled={disabled}
      onClick={onClick}
    >
      {loading && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
      {children}
    </Button>
  );
}

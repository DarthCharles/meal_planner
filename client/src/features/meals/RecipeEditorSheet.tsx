import { type ReactNode, type Ref, useRef, useState } from "react";

import { Button, Drawer, DrawerContent, DrawerHandle, DrawerTitle } from "@darthcharles/greda";
import { X } from "@darthcharles/greda/icons";

import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useI18n } from "../../i18n";

export function RecipeEditorSheet({
  title,
  children,
  contentRef,
  onDismiss,
  onRestoreFocus,
}: {
  title: string;
  children: ReactNode;
  contentRef?: Ref<HTMLDivElement>;
  onDismiss: () => void;
  onRestoreFocus: () => void;
}) {
  const { t } = useI18n();
  const narrow = useMediaQuery("(width < 760px)");
  const [direction] = useState<"bottom" | "right">(narrow ? "bottom" : "right");
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <Drawer
      open
      direction={direction}
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <DrawerContent
        ref={contentRef}
        aria-modal="true"
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          heading.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onRestoreFocus();
        }}
      >
        {direction === "bottom" && <DrawerHandle />}
        <div className="flex min-w-0 items-center justify-between gap-xs">
          <DrawerTitle ref={heading} tabIndex={-1} className="min-w-0 wrap-anywhere">
            {title}
          </DrawerTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-label={t("common.close")}
            onClick={onDismiss}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        {children}
      </DrawerContent>
    </Drawer>
  );
}

export function RecipeEditorSheetFooter({ children }: { children?: ReactNode }) {
  const { t } = useI18n();

  return (
    <footer className="mt-auto flex shrink-0 items-center justify-end gap-xs border-t border-secondary pt-sm">
      {children && <div className="me-auto">{children}</div>}
      <Button type="submit" size="lg">
        {t("meals.ingredient_manager.done")}
      </Button>
    </footer>
  );
}

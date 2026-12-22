import { type ReactNode, type RefObject, useRef } from "react";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@darthcharles/greda";
import { Ellipsis } from "@darthcharles/greda/icons";

import { SkeletonButton } from "../../components/SkeletonButton";
import { useI18n } from "../../i18n";
import { MenuShoppingAction } from "./MenuShoppingAction";

const mainActionLayout = "min-w-0 flex-1";

function WeekActionGroup({
  children,
  pending = false,
}: {
  children: ReactNode;
  pending?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div
      role={pending ? undefined : "group"}
      aria-label={pending ? undefined : t("menu.week.actions")}
      aria-hidden={pending || undefined}
      className="flex items-center gap-xs"
    >
      {children}
    </div>
  );
}

export function WeekActionsLoading({ showRegenerate }: { showRegenerate: boolean }) {
  const { t } = useI18n();
  return (
    <WeekActionGroup pending>
      {showRegenerate && (
        <SkeletonButton variant="outline" size="icon" className="shrink-0">
          <Ellipsis aria-hidden="true" />
        </SkeletonButton>
      )}
      <MenuShoppingAction className={mainActionLayout} />
      <SkeletonButton className={mainActionLayout}>{t("menu.edit.start")}</SkeletonButton>
    </WeekActionGroup>
  );
}

export function WeekActions({
  menuId,
  savedMenusKey,
  editButton,
  canEdit,
  startEditing,
  canRegenerate,
  showRegenerate,
  regenerating,
  onRegenerate,
  notice,
}: {
  menuId: string;
  savedMenusKey?: string;
  editButton: RefObject<HTMLButtonElement>;
  canEdit: boolean;
  startEditing: () => void;
  canRegenerate: boolean;
  showRegenerate: boolean;
  regenerating: boolean;
  onRegenerate: (button: HTMLButtonElement) => void;
  notice: ReactNode;
}) {
  const { t } = useI18n();
  const more = useRef<HTMLButtonElement>(null);
  const confirm = useRef(false);

  return (
    <div className="grid gap-xs">
      {notice}
      {regenerating && (
        <p role="status" className="m-0 text-caption text-secondary">
          {t("menu.week.regenerating")}
        </p>
      )}
      <WeekActionGroup>
        {showRegenerate && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                ref={more}
                variant="outline"
                size="icon"
                className="shrink-0"
                aria-label={t("menu.week.more")}
              >
                <Ellipsis aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              onCloseAutoFocus={(event) => {
                if (!confirm.current || !more.current) return;
                event.preventDefault();
                confirm.current = false;
                onRegenerate(more.current);
              }}
            >
              <DropdownMenuItem
                disabled={!canRegenerate}
                onSelect={() => {
                  confirm.current = true;
                }}
              >
                {t("menu.week.regenerate")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <MenuShoppingAction
          destination={{ menuId, from: `/menus/${menuId}`, savedMenusKey }}
          className={mainActionLayout}
        />
        <Button
          ref={editButton}
          className={mainActionLayout}
          disabled={!canEdit}
          onClick={startEditing}
        >
          {t("menu.edit.start")}
        </Button>
      </WeekActionGroup>
    </div>
  );
}

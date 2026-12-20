import { type ReactNode, type RefObject, useRef } from "react";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@darthcharles/greda";
import { Ellipsis, ShoppingBasket } from "@darthcharles/greda/icons";
import { Link } from "react-router";

import { useI18n } from "../../i18n";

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
      <div role="group" aria-label={t("menu.week.actions")} className="flex items-center gap-xs">
        <Button
          ref={editButton}
          className="grow wide:grow-0"
          disabled={!canEdit}
          onClick={startEditing}
        >
          {t("menu.edit.start")}
        </Button>
        <Button asChild variant="outline" className="grow wide:grow-0">
          <Link
            to={`/menus/${menuId}/shopping-list`}
            state={{ from: `/menus/${menuId}`, savedMenusKey }}
            aria-label={t("shopping_list.title")}
          >
            <ShoppingBasket aria-hidden="true" />
            <span className="min-[375px]:hidden">{t("menu.home.shopping_short")}</span>
            <span className="hidden min-[375px]:inline">{t("shopping_list.title")}</span>
          </Link>
        </Button>
        {showRegenerate && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button ref={more} variant="outline" size="icon" aria-label={t("menu.week.more")}>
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
      </div>
    </div>
  );
}

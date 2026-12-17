import { Fragment, useContext, useRef, useState } from "react";

import {
  Button,
  buttonVariants,
  Drawer,
  DrawerContent,
  DrawerHandle,
  DrawerTitle,
  DrawerTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ToggleGroup,
  ToggleGroupItem,
} from "@darthcharles/greda";
import {
  Archive,
  CalendarDays,
  Carrot,
  CookingPot,
  LogOut,
  Menu as MenuIcon,
  Plus,
  Users,
} from "@darthcharles/greda/icons";
import { NavLink, useLocation, useNavigate } from "react-router";

import { SignOutContext } from "../auth/SignOutProvider";
import { useMealDialog } from "../features/meals/useMealDialog";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { type Locale, useI18n } from "../i18n";

export function AppHeaderMenu() {
  // Match the tablet breakpoint in styles.css.
  const isMobile = useMediaQuery("(width < 641px)");
  const { t, locale, setLocale } = useI18n();
  const signOut = useContext(SignOutContext);
  const { openCreateMeal } = useMealDialog();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const navigationRef = useRef<HTMLElement>(null);
  const pendingAction = useRef<(() => void) | null>(null);

  function closeThen(action: () => void) {
    pendingAction.current = action;
    setOpen(false);
  }

  function onOpenAutoFocus(event: Event) {
    event.preventDefault();
    const navigation = navigationRef.current;
    const currentLink = navigation?.querySelector<HTMLAnchorElement>('a[aria-current="page"]');
    const firstLink = navigation?.querySelector<HTMLAnchorElement>("a[href]");
    (currentLink ?? firstLink)?.focus();
  }

  function onCloseAutoFocus(event: Event) {
    const action = pendingAction.current;
    if (!action) return;

    event.preventDefault();
    pendingAction.current = null;
    action();
  }

  const trigger = (
    <Button
      ref={triggerRef}
      variant="outline"
      className="h-auto min-h-11 min-w-11 shrink-0 px-xs text-xs tablet:px-sm tablet:text-sm"
    >
      <MenuIcon aria-hidden="true" />
      {t("app_header.menu")}
    </Button>
  );
  const menuLabel = t("app_header.navigation_menu");
  const actions = (
    <div className="flex flex-col gap-2xs">
      <nav
        ref={navigationRef}
        className="flex flex-col gap-2xs"
        aria-label={t("navigation.primary_navigation")}
      >
        {(
          [
            ["/", t("navigation.my_menu"), CalendarDays],
            ["/meals", t("navigation.my_meals"), CookingPot],
            ["/ingredients", t("navigation.my_ingredients"), Carrot],
            ["/saved-menus", t("navigation.saved_menus"), Archive],
            ["/settings", t("navigation.settings"), Users],
          ] as const
        ).map(([destination, label, Icon]) => (
          <Fragment key={destination}>
            {destination === "/saved-menus" && <hr className="my-2xs border-t border-primary" />}
            <NavLink
              to={destination}
              end
              className={({ isActive }) =>
                buttonVariants({
                  variant: isActive ? "default" : "ghost",
                  className: "min-h-11 w-full justify-start",
                })
              }
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                closeThen(() =>
                  navigate(destination, { replace: destination === location.pathname }),
                );
              }}
            >
              <Icon aria-hidden="true" />
              {label}
            </NavLink>
          </Fragment>
        ))}
      </nav>
      <hr className="my-2xs border-t border-primary" />
      <Button
        variant="ghost"
        className="min-h-11 w-full justify-start"
        onClick={() => closeThen(() => openCreateMeal(triggerRef.current))}
      >
        <Plus aria-hidden="true" />
        {t("app_header.add_meal_action")}
      </Button>
      <Button
        variant="ghost"
        className="min-h-11 w-full justify-start"
        onClick={() => void signOut?.().catch(() => undefined)}
      >
        <LogOut aria-hidden="true" />
        {t("auth.sign_out")}
      </Button>
      <hr className="my-2xs border-t border-primary" />
      <ToggleGroup
        type="single"
        size="sm"
        aria-label={t("app_header.language")}
        className="flex-nowrap"
        value={locale}
        onValueChange={(code) => code && setLocale(code as Locale)}
      >
        {(
          [
            ["en", "English"],
            ["es", "Español"],
          ] as const
        ).map(([code, label]) => (
          <ToggleGroupItem key={code} value={code} lang={code} className="flex-1">
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerTrigger asChild>{trigger}</DrawerTrigger>
        <DrawerContent
          aria-describedby={undefined}
          className="max-w-none gap-xs"
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <DrawerHandle />
          <DrawerTitle className="sr-only">{menuLabel}</DrawerTitle>
          {actions}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-64 max-w-[calc(100vw_-_2_*_var(--space-md))] p-xs"
        aria-label={menuLabel}
        onOpenAutoFocus={onOpenAutoFocus}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {actions}
      </PopoverContent>
    </Popover>
  );
}

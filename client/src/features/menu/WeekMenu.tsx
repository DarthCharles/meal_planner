import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { Badge, Button, DateStrip, DateStripItem } from "@darthcharles/greda";

import type { Menu } from "@api/types";

import { isApiError } from "../../api";
import { ActionBar } from "../../components/ActionBar";
import { useDialog } from "../../components/dialog/useDialog";
import { Notice } from "../../components/Notice";
import { formatLocale, type TranslationKey, useI18n } from "../../i18n";
import { useMealDialog } from "../meals/useMealDialog";
import { EditMealPicker, editMealTitle } from "./EditMealPicker";
import { useSlotChange } from "./queries";
import { type MissingSlot, reverseSlotChange } from "./slotChanges";
import type { ScheduledSlot } from "./slots";
import { useWeekScroll } from "./useWeekScroll";
import { WeekActions } from "./WeekActions";
import { WeekDay } from "./WeekDay";
import { type WeekFeedback, WeekUndoToast } from "./WeekUndoToast";

export function WeekMenu({
  menu,
  backLink,
  loadNotice,
  regenerationNotice,
  savedMenusKey,
  weekLabel,
  dates,
  status,
  today,
  wide,
  canEdit,
  saving,
  regenerating,
  canRegenerate,
  onRegenerate,
  onMissingMenu,
}: {
  menu: Menu;
  backLink: ReactNode;
  loadNotice: ReactNode;
  regenerationNotice: ReactNode;
  savedMenusKey?: string;
  weekLabel: string;
  dates: string;
  status: TranslationKey;
  today: string;
  wide: boolean;
  canEdit: boolean;
  saving: boolean;
  regenerating: boolean;
  canRegenerate: boolean;
  onRegenerate: (button: HTMLButtonElement) => void;
  onMissingMenu: () => void;
}) {
  const { t } = useI18n();
  const { openDialog } = useDialog();
  const { openMeal } = useMealDialog();
  const [editing, setEditing] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [feedback, setFeedback] = useState<WeekFeedback>();
  const [slotMissing, setSlotMissing] = useState(false);
  const feedbackId = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const resumeDay = useRef<(() => void) | undefined>();
  const focusModeControl = useRef(false);
  const current = status === "menu.saved.current";
  const { days, sticky, activeDay, scrollToDay, preserveDay } = useWeekScroll(
    current ? today : undefined,
    wide,
  );
  const { mutateAsync: saveSlot, isPending: undoing, isLocked } = useSlotChange(menu.id);
  const locked = !canEdit || saving;

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    resumeDay.current?.();
    resumeDay.current = undefined;
  }, [editing]);

  useLayoutEffect(() => {
    if (!focusModeControl.current || (!editing && locked)) return;
    const frame = requestAnimationFrame(() => {
      const button = (editing ? doneButton : editButton).current;
      if (!button || button.disabled) return;
      focusModeControl.current = false;
      button.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [editing, locked]);

  function changeMode(next: boolean) {
    resumeDay.current = preserveDay();
    focusModeControl.current = true;
    setFeedback(undefined);
    setEditing(next);
  }

  function leaveForMissing(code: MissingSlot) {
    setPickerOpen(false);
    changeMode(false);
    if (code === "menu_not_found") onMissingMenu();
    else setSlotMissing(true);
  }

  function chooseMeal(slot: ScheduledSlot, row: HTMLButtonElement) {
    if (!editing) {
      openMeal(slot.slot.meal);
      return;
    }

    setPickerOpen(true);
    openDialog({
      title: () => editMealTitle(slot),
      returnFocus: row,
      restoreScroll: true,
      fullHeight: true,
      scrollBody: true,
      onDismiss: () => setPickerOpen(false),
      content: ({ close, blockDismissal }) => (
        <EditMealPicker
          menuId={menu.id}
          initialSlot={slot}
          close={() => {
            setPickerOpen(false);
            close();
          }}
          blockDismissal={blockDismissal}
          onMissing={leaveForMissing}
          onSaved={(change, name) =>
            setFeedback({
              id: ++feedbackId.current,
              row,
              kind: "change",
              reverse: reverseSlotChange(change),
              slot,
              name,
            })
          }
        />
      ),
    });
  }

  async function undo(
    change: Extract<WeekFeedback, { kind: "change" }>,
    action: HTMLButtonElement,
  ) {
    if (locked || isLocked()) return;

    function announce(next: WeekFeedback) {
      setFeedback((current) => (current?.id === change.id ? next : current));
    }

    function finish(kind: "undone" | "stale" | "already_scheduled" | "impossible") {
      if (document.activeElement === action) change.row.focus({ preventScroll: true });
      announce({ id: ++feedbackId.current, kind });
    }

    try {
      await saveSlot(change.reverse);
      finish("undone");
    } catch (error) {
      if (isApiError(error, "menu_not_found", "slot_not_found")) {
        leaveForMissing(error.code === "menu_not_found" ? "menu_not_found" : "slot_not_found");
      } else if (isApiError(error, "stale_slot")) {
        finish("stale");
      } else if (isApiError(error, "meal_already_scheduled")) {
        finish("already_scheduled");
      } else if (
        isApiError(error, "incompatible_meal_type", "duplicate_daily_meal", "invalid_swap") ||
        (isApiError(error, "validation_failed") &&
          error.fields.meal_id?.some(({ code }) => code === "archived" || code === "not_found"))
      ) {
        finish("impossible");
      } else {
        announce({ ...change, id: ++feedbackId.current, error });
      }
    }
  }

  const reverse = feedback?.kind === "change" ? feedback.reverse : undefined;
  const showUndo =
    reverse?.kind !== "replace" ||
    !menu.days.some(({ slots }) =>
      slots.some(({ id, meal }) => id !== reverse.slotId && meal.id === reverse.payload.meal_id),
    );

  const actions = editing ? (
    <div className="space-y-xs">
      {!wide && loadNotice}
      <div className="flex items-center justify-between gap-xs">
        <p className="m-0 text-caption">{t("menu.edit.autosave")}</p>
        <Button ref={doneButton} disabled={saving} onClick={() => changeMode(false)}>
          {t("menu.edit.done")}
        </Button>
      </div>
    </div>
  ) : (
    <WeekActions
      menuId={menu.id}
      savedMenusKey={savedMenusKey}
      editButton={editButton}
      canEdit={!locked}
      startEditing={() => {
        setSlotMissing(false);
        changeMode(true);
      }}
      canRegenerate={canRegenerate && !locked}
      showRegenerate={status !== "menu.saved.past"}
      regenerating={regenerating}
      onRegenerate={onRegenerate}
      notice={
        <>
          {regenerationNotice}
          {slotMissing && <Notice>{t("errors.slot_not_found")}</Notice>}
        </>
      }
    />
  );

  return (
    <div>
      <div className={wide ? "space-y-sm" : "space-y-xs pb-xs"}>
        {!editing && (
          <header className="space-y-2xs">
            {backLink}
            <div className="wide:flex wide:items-end wide:justify-between wide:gap-sm">
              <div className="min-w-0">
                <div className="mb-2xs flex items-center gap-xs">
                  <span className="text-label text-secondary">{weekLabel}</span>
                  <Badge variant={current ? "default" : "secondary"}>{t(status)}</Badge>
                </div>
                <h2 ref={heading} tabIndex={-1} className="m-0 text-display outline-none">
                  {dates}
                </h2>
              </div>
              {wide && actions}
            </div>
          </header>
        )}
        {!editing && loadNotice}
        <div ref={sticky} className="sticky top-0 z-10 bg-background">
          {editing && (
            <header className="flex flex-wrap items-center justify-between gap-xs rounded-md bg-secondary px-md py-xs text-foreground">
              <div className="min-w-0">
                <p className="m-0 text-label">{t("menu.edit.editing")}</p>
                <h2 className="m-0 text-subtitle">{dates}</h2>
              </div>
              {wide && actions}
            </header>
          )}
          {editing && wide && loadNotice}
          {!wide && (
            <div className="py-xs">
              <DateStrip
                mode="navigate"
                aria-label={t("menu.home.choose_day")}
                locale={formatLocale()}
              >
                {menu.days.map(({ date }) => (
                  <DateStripItem
                    key={date}
                    date={date}
                    current={activeDay === date}
                    today={date === today}
                    muted={current && date < today}
                    onClick={() => scrollToDay(date)}
                  />
                ))}
              </DateStrip>
            </div>
          )}
        </div>
        <div ref={days} className="grid gap-xs">
          {menu.days.map((day) => (
            <WeekDay
              key={day.date}
              day={day}
              today={day.date === today}
              locale={formatLocale()}
              editing={editing}
              locked={locked}
              onMeal={chooseMeal}
            />
          ))}
        </div>
      </div>
      {!wide && <ActionBar ref={dock}>{actions}</ActionBar>}
      <WeekUndoToast
        feedback={feedback}
        showUndo={showUndo}
        hidden={pickerOpen}
        locked={locked}
        undo={(change, action) => void undo(change, action)}
        undoing={undoing}
        dismiss={(id) => setFeedback((current) => (current?.id === id ? undefined : current))}
        dock={dock}
        hasDock={!wide}
      />
    </div>
  );
}

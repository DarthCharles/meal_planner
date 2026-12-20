import { useCallback, useLayoutEffect, useRef, useState } from "react";

const daySelector = "[data-week-day]";
const scrollKeys = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

export function useWeekScroll(initialDate: string | undefined, wide: boolean) {
  const days = useRef<HTMLDivElement>(null);
  const sticky = useRef<HTMLDivElement>(null);
  const [activeDay, setActiveDay] = useState<string>();
  const openingDate = useRef(initialDate);
  const initialized = useRef(false);
  const jump = useRef<{ top: number; arrived: boolean }>();

  const findDay = useCallback(
    (date: string) => days.current?.querySelector<HTMLElement>(`[data-week-day="${date}"]`),
    [],
  );

  const scrollToDay = useCallback(
    (date: string, animate = true) => {
      const day = findDay(date);
      if (!day) return;

      const offset = sticky.current?.offsetHeight ?? 0;
      const desired = window.scrollY + day.getBoundingClientRect().top - offset;
      const max =
        (document.scrollingElement?.scrollHeight ?? window.innerHeight) - window.innerHeight;
      const top = Math.max(0, Math.min(max, desired));
      const smooth = animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setActiveDay(date);
      jump.current = { top, arrived: Math.abs(window.scrollY - top) < 2 || !smooth };
      window.scrollTo({ top, behavior: smooth ? "smooth" : "instant" });
    },
    [findDay],
  );

  useLayoutEffect(() => {
    if (initialized.current) return;
    const frame = requestAnimationFrame(() => {
      initialized.current = true;
      if (!wide && openingDate.current) scrollToDay(openingDate.current, false);
      else window.scrollTo({ top: 0, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollToDay, wide]);

  useLayoutEffect(() => {
    function track() {
      if (jump.current) {
        if (Math.abs(window.scrollY - jump.current.top) < 2) {
          jump.current.arrived = true;
          return;
        }
        if (!jump.current.arrived) return;
        jump.current = undefined;
      }

      const cards = Array.from(days.current?.querySelectorAll<HTMLElement>(daySelector) ?? []);
      if (!cards.length) return;
      const top = Math.max(0, sticky.current?.getBoundingClientRect().bottom ?? 0);
      const current = cards.find((day) => day.getBoundingClientRect().bottom > top + 1);
      setActiveDay((current ?? cards[cards.length - 1]).dataset.weekDay);
    }

    function finishScroll() {
      if (jump.current && Math.abs(window.scrollY - jump.current.top) >= 2) {
        jump.current = undefined;
      }
      track();
    }

    function resume() {
      jump.current = undefined;
    }

    function resumeOnKey(event: KeyboardEvent) {
      if (scrollKeys.has(event.key)) resume();
    }

    track();
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("resize", track);
    window.addEventListener("scrollend", finishScroll);
    window.addEventListener("wheel", resume, { passive: true });
    window.addEventListener("touchmove", resume, { passive: true });
    window.addEventListener("keydown", resumeOnKey);
    return () => {
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", track);
      window.removeEventListener("scrollend", finishScroll);
      window.removeEventListener("wheel", resume);
      window.removeEventListener("touchmove", resume);
      window.removeEventListener("keydown", resumeOnKey);
    };
  }, []);

  function preserveDay() {
    const day = activeDay && findDay(activeDay);
    if (!day) return;
    const stickyBottom = () => Math.max(0, sticky.current?.getBoundingClientRect().bottom ?? 0);
    const gap = Math.max(0, day.getBoundingClientRect().top - stickyBottom());
    return () => {
      const delta = day.getBoundingClientRect().top - stickyBottom() - gap;
      if (delta) window.scrollBy({ top: Math.floor(delta), behavior: "instant" });
      jump.current = { top: window.scrollY, arrived: true };
    };
  }

  return { days, sticky, activeDay, scrollToDay, preserveDay };
}

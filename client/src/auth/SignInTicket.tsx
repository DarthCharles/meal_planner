import { type ReactNode, useEffect, useState } from "react";

import { ReceiptTear } from "../components/ReceiptTear";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { formatLocale, useI18n } from "../i18n";
import { formatSignInDate } from "./signInDate";
import { signInCardWidth } from "./SignInLayout";
import { pickTicketProducts } from "./ticketProducts";

const strikeDuration = 700;
const strikeStagger = 900;
const holdDuration = 2000;
const fadeDuration = 600;
const dimDuration = 250;
const restDuration = 400;
const emptyProgress = { started: 0, done: 0, fading: false };

export function SignInTicket({ status }: { status: ReactNode }) {
  const { t } = useI18n();
  const [products] = useState(() => pickTicketProducts());
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [progress, setProgress] = useState(emptyProgress);
  const started = reducedMotion ? products.length : progress.started;
  const done = reducedMotion ? products.length : progress.done;
  const fading = !reducedMotion && progress.fading;
  const colorDuration = reducedMotion ? 0 : fading ? fadeDuration : dimDuration;

  useEffect(() => {
    if (reducedMotion) {
      setProgress(emptyProgress);
      return;
    }

    let timer: number | undefined;
    let frame: number;
    // Let the unstruck ticket paint before starting the first transition.
    afterPaint(() => beginStrike(0));

    function afterPaint(action: () => void) {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(action);
      });
    }

    function beginStrike(index: number) {
      setProgress({ started: index + 1, done: index, fading: false });
      timer = window.setTimeout(() => finishStrike(index + 1), strikeDuration);
    }

    function finishStrike(done: number) {
      setProgress({ started: done, done, fading: false });
      if (done === products.length) {
        timer = window.setTimeout(fadeOut, holdDuration);
      } else {
        timer = window.setTimeout(() => beginStrike(done), strikeStagger - strikeDuration);
      }
    }

    function fadeOut() {
      setProgress({ started: products.length, done: 0, fading: true });
      timer = window.setTimeout(() => afterPaint(resetStrikes), fadeDuration);
    }

    function resetStrikes() {
      setProgress(emptyProgress);
      timer = window.setTimeout(() => beginStrike(0), restDuration);
    }

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [reducedMotion, products.length]);

  return (
    <div
      className={`relative mx-auto mt-xl bg-card px-md pt-lg pb-xs font-mono text-sm leading-relaxed text-card-foreground shadow-md min-[390px]:px-lg wide:mt-0 wide:self-center ${signInCardWidth}`}
    >
      <div aria-hidden="true">
        <p className="m-0 text-center font-bold tracking-widest uppercase">
          {t("auth.ticket_heading")}
        </p>
        <p className="mt-2xs mb-sm text-center text-muted tabular-nums uppercase">
          {formatSignInDate(new Date(), formatLocale())}
        </p>
        <ul className="m-0 list-none border-b border-dashed border-primary p-0">
          {products.map((product, index) => {
            const struck = index < done;
            const showStrike = index < started;

            return (
              <li
                key={product}
                className={`relative flex items-center justify-between gap-xs border-t border-dashed border-primary py-xs ease-out motion-safe:transition-[color] ${struck ? "text-muted" : ""}`}
                style={{ transitionDuration: `${colorDuration}ms` }}
              >
                <span>{t(`auth.ticket_products.${product}.name`)}</span>
                <span className="shrink-0 tabular-nums">
                  {t(`auth.ticket_products.${product}.quantity`)}
                </span>
                <span
                  className={`pointer-events-none absolute inset-x-0 top-1/2 h-px origin-left bg-current ease-out ${fading ? "text-muted" : ""}`}
                  style={{
                    opacity: fading ? 0 : 1,
                    transform: showStrike ? "scaleX(1)" : "scaleX(0)",
                    transitionProperty: fading ? "opacity" : "transform",
                    transitionDuration: `${fading ? fadeDuration : showStrike && !reducedMotion ? strikeDuration : 0}ms`,
                  }}
                />
              </li>
            );
          })}
        </ul>
        <p className="mt-sm text-center font-bold tabular-nums uppercase">
          {t("auth.ticket_total", { done, total: products.length })}
        </p>
      </div>
      {status}
      <ReceiptTear />
    </div>
  );
}

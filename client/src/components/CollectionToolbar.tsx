import { type ReactNode, useEffect, useId, useRef, useState } from "react";

import { Button, Input } from "@darthcharles/greda";
import { Search, SlidersHorizontal } from "@darthcharles/greda/icons";

import { useI18n } from "../i18n";

export function CollectionToolbar({
  header,
  search,
}: {
  header: ReactNode;
  search?: {
    label: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
    filters: ReactNode;
  };
}) {
  const { t } = useI18n();
  const boundary = useRef<HTMLDivElement>(null);
  const filters = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const filtersId = useId();

  useEffect(() => {
    const target = boundary.current;
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.target.getClientRects().length === 0) return;
      const pastToolbar = entry.boundingClientRect.bottom <= 0;
      setCompact(pastToolbar);
      setExpanded(pastToolbar && !!filters.current?.contains(document.activeElement));
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const showFilters = !compact || expanded;
  return (
    <>
      <div ref={boundary} aria-hidden="true" className="h-px" />
      <div className="sticky top-0 z-10 bg-background pb-xs">
        {header}
        {search && (
          <div className={`grid rounded-lg bg-secondary ${showFilters ? "gap-sm p-md" : "p-xs"}`}>
            <div className="flex items-center gap-xs">
              <div className="relative min-w-0 flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-sm size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  type="search"
                  aria-label={search.label}
                  placeholder={search.placeholder}
                  value={search.value}
                  onChange={(event) => search.onChange(event.target.value)}
                  className={`pl-2xl ${showFilters ? "min-h-14" : "min-h-11"}`}
                />
              </div>
              {compact && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={t("collection.filters")}
                  aria-controls={filtersId}
                  aria-expanded={showFilters}
                  className="min-h-11 min-w-11 shrink-0"
                  onClick={() => setExpanded(!showFilters)}
                >
                  <SlidersHorizontal aria-hidden="true" />
                </Button>
              )}
            </div>
            <div id={filtersId} hidden={!showFilters} ref={filters}>
              {search.filters}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

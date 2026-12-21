import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { Button, Input } from "@darthcharles/greda";
import { Search, SlidersHorizontal } from "@darthcharles/greda/icons";

import { useI18n } from "../i18n";

export function CollectionToolbar({
  header,
  search,
  onVisibleHeightChange,
}: {
  header: ReactNode;
  onVisibleHeightChange: (height: number) => void;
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
  const toolbar = useRef<HTMLDivElement>(null);
  const headerRow = useRef<HTMLDivElement>(null);
  const searchRow = useRef<HTMLDivElement>(null);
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
  const compactSearch = !showFilters && !!search;

  useLayoutEffect(() => {
    const wrapper = toolbar.current;
    if (!wrapper) return;

    const compactRow = compactSearch ? searchRow.current : null;
    const reportHeight = () => {
      const bounds = wrapper.getBoundingClientRect();
      const bottom = compactRow?.getBoundingClientRect().bottom ?? bounds.bottom;
      onVisibleHeightChange(bottom - bounds.top);
    };
    reportHeight();

    const observer = new ResizeObserver(reportHeight);
    observer.observe(wrapper);
    if (compactRow && headerRow.current) {
      observer.observe(headerRow.current);
      observer.observe(compactRow);
    }
    return () => observer.disconnect();
  }, [onVisibleHeightChange, compactSearch]);

  return (
    <>
      {/* The marker ends where the toolbar starts so it consumes no page spacing. */}
      <div ref={boundary} aria-hidden="true" className="absolute -top-px size-px" />
      <div
        ref={toolbar}
        data-testid="collection-toolbar"
        className={`pointer-events-none sticky top-0 z-10 pb-xs ${showFilters ? "bg-background" : ""}`}
      >
        <div ref={headerRow} className="pointer-events-auto bg-background">
          {header}
        </div>
        {search && (
          // Keep the search row and filters in flow so the list never moves on collapse.
          <div
            className={`relative grid gap-sm rounded-lg p-md ${showFilters ? "pointer-events-auto bg-secondary" : ""}`}
          >
            <div className="h-xl">
              <div
                ref={searchRow}
                data-testid={showFilters ? undefined : "compact-collection-toolbar"}
                className={
                  showFilters
                    ? undefined
                    : "pointer-events-auto absolute inset-x-0 top-0 bg-background pb-xs"
                }
              >
                <div
                  className={`flex items-center gap-xs ${showFilters ? "" : "rounded-lg bg-secondary p-xs"}`}
                >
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
                      className="pl-2xl"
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
                      className="shrink-0"
                      onClick={() => setExpanded(!showFilters)}
                    >
                      <SlidersHorizontal aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <div id={filtersId} ref={filters} className={showFilters ? undefined : "invisible"}>
              {search.filters}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

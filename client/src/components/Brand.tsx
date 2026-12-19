import { FlowerArt } from "./FlowerArt";

export function Brand({ nameAs: Name = "h1" }: { nameAs?: "h1" | "span" }) {
  return (
    <div className="flex items-center gap-xs tablet:gap-sm">
      <div className="grid size-[44px] shrink-0 -rotate-6 place-items-center rounded-[12px_12px_12px_4px] bg-primary">
        <FlowerArt className="h-auto w-[40px] rotate-6" />
      </div>
      <Name className="m-0 font-heading text-[24px] font-semibold tracking-[-.02em] tablet:text-[27px]">
        comal
      </Name>
    </div>
  );
}

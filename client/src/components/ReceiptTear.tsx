import { useId } from "react";

export function ReceiptTear() {
  const tearId = useId();

  return (
    <svg aria-hidden="true" className="absolute top-full left-0 h-3 w-full text-card">
      <defs>
        <pattern id={tearId} width="20" height="12" patternUnits="userSpaceOnUse">
          <path fill="currentColor" d="M0 0H20V2L10 12 0 2Z" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${tearId})`} />
    </svg>
  );
}

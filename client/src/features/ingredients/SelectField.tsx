import { useId, useState } from "react";

import {
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@darthcharles/greda";

export function SelectField({
  label,
  value,
  placeholder,
  onChange,
  options,
  disabled,
  error,
  inputRef,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled: boolean;
  error?: string;
  inputRef?: (instance: HTMLButtonElement | null) => void;
}) {
  const id = useId();
  // The list opens inside the field, so a dialog around it keeps focus and scrolling.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return (
    <div ref={setContainer} className="grid min-w-0 content-start gap-xs">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger
          id={id}
          ref={inputRef}
          type="button"
          className="w-full min-w-0 whitespace-normal text-left"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent container={container}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} role="alert" className="m-0 text-caption text-destructive">
      {message}
    </p>
  ) : null;
}

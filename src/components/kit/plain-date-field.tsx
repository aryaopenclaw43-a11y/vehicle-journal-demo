"use client";

import { useEffect, useId, useRef, useState } from "react";

import { parsePlainDate } from "@/lib/plain-dates";
import { useHistoricalDate } from "@/lib/use-historical-date";

export function PlainDateField({
  label,
  name,
  today,
  min,
  max = today,
  defaultValue,
  required,
  className,
}: {
  label: string;
  name: string;
  today: string;
  min?: string;
  max?: string;
  defaultValue?: string;
  required?: boolean;
  className: string;
}) {
  const id = useId();
  const calendar = useRef<HTMLInputElement>(null);
  const words = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [phrase, setPhrase] = useState("");
  const historical = useHistoricalDate(phrase);
  const historicalDay = historical && "day" in historical ? historical.day : null;
  const historicalMessage = historical && "message" in historical ? historical.message : null;
  const outsideRange = historicalDay !== null && (historicalDay > max || (min !== undefined && historicalDay < min));
  const lookupError = outsideRange ? "The recorded date is outside the range for this field." : historicalMessage;
  const message = lookupError ?? (historicalDay ? "" : error);
  const future = max > today;
  const example = future ? "in two weeks" : "last Friday";

  useEffect(() => {
    const input = words.current;
    const form = input?.form;
    if (!input || !form) return;
    const reset = () => {
      input.setCustomValidity("");
      setError("");
      setPhrase("");
    };
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, []);

  useEffect(() => {
    if (!historicalDay && !lookupError) return;
    words.current?.setCustomValidity(lookupError ?? "");
    if (historicalDay && !lookupError && calendar.current) calendar.current.value = historicalDay;
  }, [historicalDay, lookupError]);

  return (
    <div className="grid min-w-0 content-start gap-1">
      <label className="grid gap-1">
        {label}
        <input
          ref={calendar}
          type="date"
          name={name}
          min={min}
          max={max}
          defaultValue={defaultValue}
          required={required}
          className={className}
          onChange={() => {
            if (words.current) {
              words.current.value = "";
              words.current.setCustomValidity("");
            }
            setError("");
            setPhrase("");
          }}
        />
      </label>
      <label className="grid gap-1 text-sm text-text-2">
        {label} in words (optional)
        <input
          ref={words}
          type="text"
          maxLength={100}
          placeholder={`For example, ${example}`}
          className={className}
          aria-invalid={message && !(historical && "pending" in historical) ? true : undefined}
          aria-describedby={message ? id : undefined}
          onInvalid={(event) => setError(event.currentTarget.validationMessage)}
          onChange={(event) => {
            const input = event.currentTarget;
            const text = input.value.trim();
            if (text === phrase) return;
            const date = parsePlainDate(text, today, { min, max });
            input.setCustomValidity(text && !date ? `Enter a date in range, such as “${example}”, or use the calendar.` : "");
            setPhrase(text);
            setError("");
            if (date && calendar.current) calendar.current.value = date;
          }}
        />
      </label>
      {message && <p id={id} role={historical && "pending" in historical ? "status" : "alert"} className="text-sm text-text-2">{message}</p>}
    </div>
  );
}

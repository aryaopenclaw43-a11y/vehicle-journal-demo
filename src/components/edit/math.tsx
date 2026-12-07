import type { ReactNode } from "react";

/** One line of a receipt: an operator (+ − × ÷ =) in the left column, a label, a value and an optional note. */
export type MathRow = {
  op?: "+" | "−" | "×" | "÷" | "=";
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
};

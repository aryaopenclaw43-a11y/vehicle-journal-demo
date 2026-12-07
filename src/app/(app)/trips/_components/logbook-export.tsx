"use client";

import { useState } from "react";

import { Download } from "lucide-react";

import { Btn, DatePicker } from "@/components/kit";

export function LogbookExport({ defaultFrom, defaultTo }: { defaultFrom: string; defaultTo: string }) {
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const href = (format: "csv" | "pdf") => `/api/logbook?from=${from}&to=${to}&format=${format}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <DatePicker label="From" value={from} onChange={setFrom} />
        <DatePicker label="To" value={to} onChange={setTo} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn variant="primary" asChild>
          <a href={href("pdf")}>
            <Download aria-hidden />
            Download PDF
          </a>
        </Btn>
        <Btn asChild>
          <a href={href("csv")}>
            <Download aria-hidden />
            CSV
          </a>
        </Btn>
      </div>
    </div>
  );
}

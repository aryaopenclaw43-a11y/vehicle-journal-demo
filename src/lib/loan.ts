// Car loan: monthly amortization. Interest each month = balance x yearly rate / 12.
// Banks often charge interest daily, so the bank statement can differ by a few dollars.

export type LoanInput = {
  principal: number; // amount borrowed (price with tax and freight, minus the down payment)
  ratePct: number; // yearly interest, e.g. 6.25
  payment: number; // fixed monthly payment
  firstPayment: string; // YYYY-MM-DD
};

export type LoanRow = { n: number; date: string; payment: number; interest: number; principal: number; balance: number };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function addMonths(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  const total = m - 1 + n;
  const year = y + Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

export function loanSchedule(l: LoanInput): LoanRow[] {
  const rate = l.ratePct / 100 / 12;
  const rows: LoanRow[] = [];
  let balance = l.principal;
  // A payment smaller than the first month's interest would never pay the loan off.
  if (l.payment <= balance * rate || l.principal <= 0) return rows;
  for (let n = 1; balance > 0.005 && n <= 600; n++) {
    const interest = r2(balance * rate);
    const payment = r2(Math.min(l.payment, balance + interest));
    const principal = r2(payment - interest);
    balance = r2(balance - principal);
    rows.push({ n, date: addMonths(l.firstPayment, n - 1), payment, interest, principal, balance });
  }
  return rows;
}

/** Totals for the whole loan and for what has been paid up to `today`. */
export function loanSummary(l: LoanInput, today: string) {
  const rows = loanSchedule(l);
  const paid = rows.filter((r) => r.date <= today);
  const sum = (list: LoanRow[], k: "payment" | "interest" | "principal") => r2(list.reduce((s, r) => s + r[k], 0));
  const next = rows.find((r) => r.date > today) ?? null;
  return {
    months: rows.length,
    lastPayment: rows.at(-1) ?? null,
    totalInterest: sum(rows, "interest"),
    totalPaid: sum(rows, "payment"),
    paidCount: paid.length,
    paidSoFar: sum(paid, "payment"),
    interestSoFar: sum(paid, "interest"),
    principalSoFar: sum(paid, "principal"),
    balance: paid.length ? paid[paid.length - 1].balance : l.principal,
    next,
  };
}

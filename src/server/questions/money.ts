import "server-only";

import { getExpenses } from "../journal-data";
import { CATEGORY_LABELS } from "../money-extra";
import { getHomeMoney, getMoneyPage, getMoneyPeriod } from "../money";
import { answer, empty, total } from "./answers";
import { dayName, dollars, inDays, notRecorded, num } from "./ctx";
import type { Question } from "./types";

const href = "/money";
const money = (id: string, text: string, keywords: string, run: Question["answer"], period = false): Question => ({
  id: `money-${id}`,
  category: "money",
  text,
  keywords,
  blank: period ? "period" : undefined,
  answer: run,
});

export const MONEY = [
  money("paid", "How much of the car is paid off?", "payments progress down payment", async () => {
    const { goal } = await getHomeMoney();
    return answer(
      `${dollars(goal.paidOff)} paid toward the car`,
      href,
      [
        { label: "Down payment", value: dollars(goal.loan.down) },
        { op: "+", label: "Scheduled bank payments made", value: dollars(goal.loan.paidSoFar) },
        { op: "=", label: "Paid so far", value: dollars(goal.paidOff) },
      ],
      [`${num(goal.pct * 100, 1)}% of the full cost goal, including scheduled interest.`],
    );
  }),
  money("balance", "How much is still owed on the loan?", "balance principal remaining bank", async () => {
    const {
      goal: { loan },
    } = await getHomeMoney();
    return answer(
      `${dollars(loan.balance)} remaining on the loan`,
      href,
      [
        { label: "Amount borrowed", value: dollars(loan.principal) },
        { op: "−", label: "Loan principal repaid", value: dollars(loan.principalSoFar) },
        { op: "=", label: "Estimated remaining balance", value: dollars(loan.balance) },
      ],
      ["Based on the Journal’s amortization schedule."],
    );
  }),
  money("payoff", "When will the loan be paid off at this pace?", "date planner monthly lump sum", async () => {
    const { home, planner: p } = await getMoneyPage();
    if (home.goal.loan.balance <= 0) return empty("The loan is paid off on the Journal’s schedule.", "/money/planner");
    if (!p.withPlan.endDate)
      return notRecorded("The current planner inputs do not produce a payoff date.", "/money/planner");
    return answer(
      `Projected payoff ${dayName(p.withPlan.endDate)}`,
      "/money/planner",
      [
        { label: "Monthly bank payment", value: dollars(p.payment) },
        { label: "Monthly gas saved", value: dollars(p.gasMonthly) },
        { label: "Monthly Uber amount set aside", value: dollars((p.uberMonthly * p.savePct) / 100) },
        { label: "Lump-sum threshold", value: dollars(p.lumpSum) },
        { op: "=", label: "Payments remaining under the plan", value: num(p.withPlan.months) },
      ],
      p.bankOnly.endDate ? [`The bank-only schedule ends ${dayName(p.bankOnly.endDate)}.`] : [],
    );
  }),
  money("earned", "How much has the car earned back so far?", "return gas saved uber contributions", async () => {
    const { goal, contributions: c } = await getHomeMoney();
    return answer(`${dollars(goal.earnedBack)} earned back`, href, [
      { label: `Uber share at ${num(c.split * 100)}%`, value: dollars(c.uber * c.split) },
      { op: "+", label: "Gas savings after electricity", value: dollars(c.gasSaved) },
      { op: "=", label: "Earned back", value: dollars(goal.earnedBack) },
    ]);
  }),
  money(
    "covers",
    "How much of each $500 payment does the car cover?",
    "monthly earnings coverage verdict",
    async () => {
      const { goal } = await getHomeMoney();
      if (goal.loan.payment <= 0)
        return notRecorded("Set a positive monthly loan payment to calculate coverage.", href);
      const share = `${num((goal.paceMonthly / goal.loan.payment) * 100, 1)}%`;
      return answer(
        `${share} of the ${dollars(goal.loan.payment)} payment`,
        href,
        [
          { label: "Monthly earned-back pace", value: dollars(goal.paceMonthly) },
          { op: "÷", label: "Current scheduled payment", value: dollars(goal.loan.payment) },
          { op: "=", label: "Portion covered", value: share },
        ],
        ["Uses the Money page’s recent pace and your current payment setting."],
      );
    },
  ),
  money("jar", "How much is in the jar?", "balance fsd twenty expenses", async () => {
    const { jar, contributions: c } = await getHomeMoney();
    return answer(`${dollars(jar.balance)} in the jar`, href, [
      { label: `Jar share of Uber earnings (${num((1 - c.split) * 100)}%)`, value: dollars(c.uber * (1 - c.split)) },
      { op: "−", label: "Logged expenses", value: dollars(jar.expensesTotal) },
      { op: "=", label: "Jar balance", value: dollars(jar.balance) },
    ]);
  }),
  money(
    "gas-saved",
    "How much gas money did I save {period}?",
    "fuel avoided comparison electricity savings",
    async ({ range }) => {
      const m = await getMoneyPeriod(range.from, range.to);
      if (!m.km) return empty(`No distance in the Money model ${range.phrase}.`, href);
      return answer(
        `${dollars(m.saved)} saved ${range.phrase}`,
        href,
        [
          { label: `Estimated fuel for the ${m.compareCar}`, value: dollars(m.gas) },
          { op: "−", label: "Estimated electricity", value: dollars(m.electricity) },
          { op: "=", label: "Savings", value: dollars(m.saved) },
        ],
        [`Includes estimated distance across gaps from the Money page’s ${num(m.km, 1)} km total.`],
      );
    },
    true,
  ),
  money(
    "gas-cost",
    "What would {period} have cost in gas?",
    "fuel civic rav4 gasoline estimate",
    async ({ range }) => {
      const m = await getMoneyPeriod(range.from, range.to);
      if (!m.km) return empty(`No distance in the Money model ${range.phrase}.`, href);
      return answer(
        `${dollars(m.gas)} in estimated gas ${range.phrase}`,
        href,
        [
          { label: "Distance from the Money model", value: `${num(m.km, 1)} km` },
          { op: "=", label: "Distance × fuel use × gas price by day", value: dollars(m.gas) },
        ],
        [`Based on the configured ${m.compareCar} comparison and saved gas prices.`],
      );
    },
    true,
  ),
  money(
    "spent",
    "What did I spend on the car {period}?",
    "cash costs insurance electricity expenses payments",
    async ({ range }) => {
      const m = await getMoneyPeriod(range.from, range.to);
      const expenses = total(m.expenses, (e) => e.amount);
      const spent = m.down + m.payments + m.insurance + m.electricity + expenses;
      return answer(
        `${dollars(spent)} in car costs ${range.phrase}`,
        href,
        [
          { label: "Down payment and scheduled loan payments", value: dollars(m.down + m.payments) },
          { op: "+", label: "Scheduled insurance", value: dollars(m.insurance) },
          { op: "+", label: "Estimated electricity", value: dollars(m.electricity) },
          { op: "+", label: "Logged expenses", value: dollars(expenses) },
          { op: "=", label: "Total cost", value: dollars(spent) },
        ],
        ["Uses the Money page’s paid-cost calculation."],
      );
    },
    true,
  ),
  money(
    "biggest",
    "What was my biggest expense {period}?",
    "largest purchase receipt expense entry",
    async ({ range }) => {
      const rows = (await getExpenses()).filter((e) => inDays(e.day, range)).sort((a, b) => b.amount - a.amount);
      if (!rows.length) return empty(`No expense entries ${range.phrase}.`, "/money/entries");
      const row = rows[0];
      const label = CATEGORY_LABELS[row.category] ?? row.category;
      return answer(
        `${dollars(row.amount)} for ${label}`,
        "/money/entries",
        [
          { label: "Expense entries compared", value: num(rows.length) },
          { op: "=", label: "Largest logged expense", value: dollars(row.amount) },
        ],
        [dayName(row.day), ...(row.note ? [row.note] : [])],
      );
    },
    true,
  ),
  money("per-km", "What has the car cost per km all in?", "all-in average ownership cost kilometre", async () => {
    const { costs: c } = await getMoneyPage();
    if (!c.km) return notRecorded("No distance is available for the Money page’s cost model.", href);
    const perKm = dollars(c.spreadTotal / c.km);
    return answer(`${perKm} per km all in`, href, [
      {
        label: "Loan cost spread over its term, plus insurance, electricity and expenses",
        value: dollars(c.spreadTotal),
      },
      { op: "÷", label: "Distance since the goal began", value: `${num(c.km, 1)} km` },
      { op: "=", label: "Cost per kilometre", value: perKm },
    ]);
  }),
  money("interest", "How much interest have I paid so far?", "bank finance interest amortization", async () => {
    const {
      goal: { loan },
    } = await getHomeMoney();
    return answer(
      `${dollars(loan.interestSoFar)} in scheduled interest`,
      href,
      [
        { label: "Scheduled bank payments made", value: dollars(loan.paidSoFar) },
        { op: "−", label: "Principal repaid", value: dollars(loan.principalSoFar) },
        { op: "=", label: "Interest so far", value: dollars(loan.interestSoFar) },
      ],
      ["The bank’s actual interest may differ from the Journal estimate."],
    );
  }),
];

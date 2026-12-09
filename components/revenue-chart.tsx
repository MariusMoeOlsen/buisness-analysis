// Revenue per month as plain HTML bars: six bars don't need a chart library.
// One series, so no legend: the heading names it, and each bar has its value
// written above it (so the numbers never depend on colour or hovering).

export type MonthBar = { label: string; value: number; note?: string };

const formatNok = (n: number) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} kr`;
const formatK = (n: number) => `${Math.round(n / 1000)}k`;

export function RevenueChart({ bars }: { bars: MonthBar[] }) {
  const max = Math.max(...bars.map((b) => b.value));
  const summary = bars.map((b) => `${b.label}: ${formatNok(b.value)}`).join(", ");

  return (
    <div role="img" aria-label={`Omsetning per måned. ${summary}`}>
      <div className="flex h-48 items-end gap-2 border-b border-zinc-300 sm:gap-4">
        {bars.map((bar) => (
          <div key={bar.label} className="flex h-full flex-1 flex-col justify-end" title={`${bar.label}: ${formatNok(bar.value)}`}>
            <span className="mb-1 text-center text-xs font-medium tabular-nums text-zinc-700">{formatK(bar.value)}</span>
            <div
              className={`rounded-t ${bar.note ? "bg-emerald-300" : "bg-emerald-600"} transition-opacity hover:opacity-80`}
              style={{ height: `${(bar.value / max) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2 sm:gap-4">
        {bars.map((bar) => (
          <div key={bar.label} className="flex-1 text-center text-xs text-zinc-500">
            {bar.label}
            {bar.note && <div className="font-medium text-zinc-700">{bar.note}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

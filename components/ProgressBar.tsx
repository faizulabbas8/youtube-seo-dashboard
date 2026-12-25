export function ProgressBar({
  label,
  current,
  goal,
  format,
}: {
  label: string;
  current: number;
  goal: number;
  format: (n: number) => string;
}) {
  const pct = Math.min(100, (current / goal) * 100);
  const met = current >= goal;

  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="font-medium text-neutral-200">{label}</span>
        <span className={met ? "text-emerald-400" : "text-neutral-400"}>
          {format(current)} / {format(goal)}
        </span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-neutral-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            met ? "bg-emerald-500" : "bg-indigo-500"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

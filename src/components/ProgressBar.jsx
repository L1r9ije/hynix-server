export default function ProgressBar({ value, max, label }) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-zinc-500">{label}</span>
        <span className="font-semibold" style={{ color: "var(--accent)" }}>{value} GB</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full transition-all duration-200"
          style={{
            width: `${pct}%`,
            backgroundImage: "linear-gradient(90deg, var(--accent-dark), var(--accent))",
          }}
        />
      </div>
    </div>
  );
}

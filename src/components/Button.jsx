export default function Button({ children, variant = "primary", className = "", ...props }) {
  const base = "no-drag rounded-[12px] px-6 py-2.5 text-[13px] font-bold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50";

  const variants = {
    primary:   "bg-white text-[#111114] hover:brightness-95",
    accent:    "text-white hover:brightness-110",
    secondary: "border border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]",
    danger:    "border border-rose-500/20 bg-rose-500/[0.08] text-rose-400 hover:bg-rose-500/[0.14]",
  };

  return (
    <button
      className={`${base} ${variants[variant] ?? variants.primary} ${className}`.trim()}
      style={
        variant === "accent"
          ? { backgroundImage: "linear-gradient(90deg, var(--accent-dark), var(--accent))", boxShadow: "0 8px 24px var(--accent-glow)" }
          : undefined
      }
      {...props}
    >
      {children}
    </button>
  );
}

import { clsx } from "clsx";

export function Badge({ children, variant = "default", className }) {
  const variants = {
    default: "bg-stone-800 text-stone-200",
    success: "bg-emerald-950 text-emerald-300",
    muted: "bg-stone-800 text-stone-400",
    gold: "bg-gold/10 text-gold",
  };
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        variants[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

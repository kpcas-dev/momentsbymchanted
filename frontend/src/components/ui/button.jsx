import { clsx } from "clsx";

// Small local primitive following the shadcn component convention.
export function Button({
  className,
  variant = "outline",
  type = "button",
  ...props
}) {
  const variants = {
    outline:
      "border border-stone-700 bg-transparent text-cream hover:bg-stone-800",
    ghost: "bg-transparent text-stone-400 hover:bg-stone-800 hover:text-cream",
    secondary:
      "border border-stone-700 bg-stone-900 text-cream hover:bg-stone-800",
  };
  return (
    <button
      type={type}
      className={clsx(
        "inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

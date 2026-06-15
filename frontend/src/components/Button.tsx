import { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "ghost";
};

const VARIANTS: Record<NonNullable<Props["variant"]>, string> = {
  default: "border border-border-strong bg-surface text-text hover:bg-surface-2",
  primary: "border border-accent bg-accent text-white hover:opacity-90",
  ghost: "border border-transparent text-text-2 hover:bg-surface-2 hover:text-text",
};

export default function Button({ variant = "default", className = "", ...props }: Props) {
  return (
    <button
      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] text-[13px] font-medium font-sans transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

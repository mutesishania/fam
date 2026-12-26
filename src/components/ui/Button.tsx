import React from "react";
import Link from "next/link";

type ButtonVariant = "primary" | "quiet" | "destructive" | "ghost";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-forest text-[#FAF8F5] border border-forest hover:bg-forest-dark hover:border-forest-dark disabled:opacity-50 disabled:cursor-not-allowed",
  quiet:
    "bg-linen text-ink border border-transparent hover:bg-linen-deep hover:border-border-soft disabled:opacity-50 disabled:cursor-not-allowed",
  destructive:
    "bg-error text-[#FAF8F5] border border-error hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed",
  ghost:
    "bg-transparent text-forest border border-transparent hover:bg-linen hover:border-border-soft/80 disabled:opacity-50 disabled:cursor-not-allowed",
};

const baseControlClasses =
  "inline-flex min-h-[44px] max-w-full items-center justify-center gap-2 rounded-[6px] px-4 py-2.5 text-center text-[15px] font-semibold leading-5 transition-all duration-150 ease-out active:translate-y-[0.5px] active:scale-[0.99] sm:px-5 sm:whitespace-nowrap";

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
}) {
  return (
    <button
      type={type}
      className={`${baseControlClasses} cursor-pointer ${variantClasses[variant]} ${className}`}
      {...props}
    />
  );
}

export function LinkButton({
  href,
  variant = "primary",
  className = "",
  children,
}: {
  href: string;
  variant?: ButtonVariant;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`${baseControlClasses} ${variantClasses[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}

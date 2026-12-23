import React from "react";

export function Field({
  label,
  htmlFor,
  help,
  error,
  children,
  className = "",
}: {
  label: string;
  htmlFor?: string;
  help?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="text-[15px] font-semibold leading-5 text-ink"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[14px] leading-5 text-error">
          {error}
        </p>
      ) : help ? (
        <p className="text-[14px] leading-5 text-muted">{help}</p>
      ) : null}
    </div>
  );
}

export const inputClass =
  "min-h-[44px] w-full rounded-[6px] border border-outline bg-white px-3.5 py-2 text-[16px] text-ink placeholder:text-muted/75 hover:border-ink/60 focus:border-forest focus:outline-2 focus:outline-forest focus:outline-offset-0 transition-colors duration-150";

export const selectClass =
  "min-h-[44px] w-full rounded-[6px] border border-outline bg-white px-3 py-2 text-[16px] text-ink hover:border-ink/60 focus:border-forest focus:outline-2 focus:outline-forest focus:outline-offset-0 transition-colors duration-150 cursor-pointer";

export const textareaClass =
  "w-full rounded-[6px] border border-outline bg-white px-3.5 py-2.5 text-[16px] leading-relaxed text-ink placeholder:text-muted/75 hover:border-ink/60 focus:border-forest focus:outline-2 focus:outline-forest focus:outline-offset-0 transition-colors duration-150";

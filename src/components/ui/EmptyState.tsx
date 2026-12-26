import React from "react";

export function EmptyState({
  title,
  description,
  action,
  secondaryAction,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}) {
  return (
    <div className="surface-card mx-auto my-6 flex max-w-[580px] flex-col items-center px-6 py-11 text-center sm:px-10 sm:py-13">
      <div className="mb-4 h-1 w-12 rounded-full bg-forest/70" />
      <h2 className="font-serif text-[26px] font-semibold leading-8 text-ink sm:text-[32px] sm:leading-10">
        {title}
      </h2>
      <p className="mt-3 max-w-[52ch] text-[16px] leading-relaxed text-muted">
        {description}
      </p>
      {(action || secondaryAction) && (
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

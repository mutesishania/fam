import React from "react";

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({
  name,
  portraitId,
  size = "md",
  square = false,
  className = "",
}: {
  name: string;
  portraitId?: string | null;
  size?: "sm" | "md" | "lg" | "portrait";
  square?: boolean;
  className?: string;
}) {
  const sizeClass =
    size === "sm"
      ? "h-10 w-10 text-[14px]"
      : size === "md"
        ? "h-12 w-12 text-[16px]"
        : size === "lg"
          ? "h-16 w-16 text-[20px]"
          : "aspect-[4/5] w-full max-w-[300px] text-[42px]";

  const shapeClass = square || size === "portrait" ? "rounded-[6px]" : "rounded-full";
  const imgSize = size === "portrait" ? "1200" : "160";

  if (portraitId) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden border border-border-soft/80 bg-linen transition-colors duration-150 ${shapeClass} ${sizeClass} ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/media/${portraitId}?size=${imgSize}`}
          alt={name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center border border-border-soft/80 bg-linen-deep font-serif font-semibold text-clay transition-colors duration-150 group-hover:border-clay/40 ${shapeClass} ${sizeClass} ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}

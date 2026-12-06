import clsx from "clsx";

/** Brand mark: an open page with a spark, on an indigo tile with a soft top highlight. */
export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const box = { sm: "h-6 w-6 rounded-md", md: "h-8 w-8 rounded-lg", lg: "h-12 w-12 rounded-xl" }[size];
  const icon = { sm: "h-3.5 w-3.5", md: "h-[18px] w-[18px]", lg: "h-6 w-6" }[size];
  return (
    <span className={clsx("relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-b from-brand-500 to-brand-700 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_1px_2px_rgb(0_0_0/0.3)]", box)}>
      <svg viewBox="0 0 24 24" fill="none" className={clsx("relative z-10", icon)} aria-hidden>
        <path d="M4 6.5c2.6-1 5.2-1 8 .6 2.8-1.6 5.4-1.6 8-.6v11c-2.6-1-5.2-1-8 .6-2.8-1.6-5.4-1.6-8-.6v-11Z"
          stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" opacity="0.95" />
        <path d="M12 7.1v11.1" stroke="currentColor" strokeWidth="1.7" opacity="0.55" />
        <path d="M17.5 1.8l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7.7-1.9Z" fill="currentColor" />
      </svg>
    </span>
  );
}

import type { ReactNode } from "react";

/**
 * Centered column for the account screens: a surface panel from tablet width,
 * the bare page on phones where the panel would only eat the gutter.
 */
export function AuthPage({
  title,
  description,
  footer,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="gutter flex justify-center py-8 md:min-h-[calc(100dvh-72px-4rem)] md:items-center md:py-12">
      <section
        aria-labelledby="auth-page-title"
        className="flex w-full max-w-[420px] animate-rise flex-col gap-7 sm:rounded-panel sm:bg-surface sm:p-8 sm:shadow-float"
      >
        <header className="flex flex-col gap-2.5">
          <h1
            id="auth-page-title"
            className="font-display text-[2rem] leading-[1.1] font-extrabold tracking-[-0.02em]"
          >
            {title}
          </h1>
          {description ? (
            <p className="text-md text-muted">{description}</p>
          ) : null}
        </header>
        {children}
        {footer ? (
          <div className="border-t border-line pt-5 text-md text-muted">
            {footer}
          </div>
        ) : null}
      </section>
    </div>
  );
}

/** Inline link in the account screens' running text. */
export const authLinkClass =
  "font-semibold text-reason underline-offset-4 hover:underline";

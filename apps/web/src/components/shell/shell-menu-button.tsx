/** Ids let the shell hand focus between the two toggles when the sidebar opens or closes. */
export const SIDEBAR_CLOSE_BUTTON_ID = "shell-sidebar-close";
export const TOPBAR_OPEN_BUTTON_ID = "shell-topbar-open";

type ShellMenuButtonProps = {
  id?: string;
  label: string;
  onClick: () => void;
  className?: string;
};

export function ShellMenuButton({
  id,
  label,
  onClick,
  className,
}: ShellMenuButtonProps) {
  return (
    <button
      id={id}
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center text-[hsl(var(--muted-foreground))] transition-colors hover:text-[hsl(var(--foreground))] ${className ?? ""}`}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden
      >
        <title>Menu</title>
        <path d="M2 5h14M2 9h14M2 13h14" />
      </svg>
    </button>
  );
}

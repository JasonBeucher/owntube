export type NavItem = {
  href: string;
  label: string;
  /** Shorter label for the phone tab bar. */
  shortLabel: string;
  icon: "home" | "subscriptions" | "shorts" | "library";
  requiresAccount: boolean;
};

export const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/",
    label: "Home",
    shortLabel: "Home",
    icon: "home",
    requiresAccount: false,
  },
  {
    href: "/subscriptions",
    label: "Subscriptions",
    shortLabel: "Subscriptions",
    icon: "subscriptions",
    requiresAccount: true,
  },
  {
    href: "/shorts",
    label: "Shorts",
    shortLabel: "Shorts",
    icon: "shorts",
    requiresAccount: false,
  },
  {
    href: "/library",
    label: "My owntube",
    shortLabel: "Mine",
    icon: "library",
    requiresAccount: true,
  },
];

export function isNavItemActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

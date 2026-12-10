type MovableParent = HTMLElement & {
  moveBefore?: (node: Node, child: Node | null) => void;
};

/**
 * Moves the player's element into another container without reloading it.
 * `moveBefore` keeps every bit of element state (Chrome 133+); elsewhere
 * `appendChild` works too, because a media element re-inserted within the
 * same task never sees the "removed from document" pause.
 */
export function moveInto(container: HTMLElement, element: HTMLElement): void {
  const parent = container as MovableParent;
  if (typeof parent.moveBefore === "function" && element.isConnected) {
    try {
      parent.moveBefore(element, null);
      return;
    } catch {
      // Different documents or a detached container: fall back below.
    }
  }
  container.appendChild(element);
}

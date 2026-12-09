/** Each query keeps only its latest result while its screen is covered. */
export function createVisibleCommit() {
  let pending: (() => void) | null = null;
  return {
    run(commit: () => void, visible: boolean): void {
      if (!visible) {
        pending = commit;
        return;
      }
      pending = null;
      commit();
    },
    flush(): void {
      const commit = pending;
      pending = null;
      commit?.();
    },
  };
}

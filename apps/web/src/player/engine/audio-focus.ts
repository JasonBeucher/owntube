/** Anything that can be told to stop making sound. */
type Audible = { pause(): void };

let holder: Audible | null = null;

/**
 * One player is audible at a time: a player that starts playing with sound
 * pauses whichever one had it before (the mini player when a Short starts,
 * a muted preview never takes it).
 */
export function claimAudioFocus(player: Audible): void {
  if (holder && holder !== player) holder.pause();
  holder = player;
}

export function releaseAudioFocus(player: Audible): void {
  if (holder === player) holder = null;
}

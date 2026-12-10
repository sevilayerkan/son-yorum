export interface BotSlot {
  token: number;
  timer: ReturnType<typeof setTimeout> | null;
}

/** Replaces any pending bot timer. The previous callback sees a stale token and does nothing. */
export function armBotSlot(slot: BotSlot, delay: number, fire: (token: number) => void): void {
  if (slot.timer) clearTimeout(slot.timer);
  slot.token += 1;
  const token = slot.token;
  slot.timer = setTimeout(() => {
    if (slot.token !== token) return;
    slot.timer = null;
    fire(token);
  }, delay);
}

export function cancelBotSlot(slot: BotSlot): void {
  if (slot.timer) clearTimeout(slot.timer);
  slot.timer = null;
  slot.token += 1;
}

/** A bot command is applied only for the version and actor it was chosen for. */
export function botActionIsCurrent(
  ticketVersion: number,
  roomVersion: number,
  actorId: string,
  dueId: string | null,
): boolean {
  return ticketVersion === roomVersion && dueId === actorId;
}

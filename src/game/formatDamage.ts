/** Preserve positive fractional hits in player-facing combat text. */
export function formatDamage(amount: number): string {
  return amount > 0 && amount < 1 ? '<1' : Math.round(amount).toLocaleString('en-US');
}

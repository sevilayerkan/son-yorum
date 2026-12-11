/** One column on a phone, two from a tablet width upward. */
export function dashboardColumns(width: number): 1 | 2 {
  return width < 720 ? 1 : 2;
}

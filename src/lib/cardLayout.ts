/**
 * Compute 12-column desktop row spans for paired catalogue cards based on title length.
 * Gives longer titles wider 7-column (or balanced 6-column) cards and shorter titles 5-column cards.
 */
export function computeTitleWeightedSpans(items: ReadonlyArray<{ title?: string | null }>): Array<5 | 6 | 7 | 12> {
  const spans: Array<5 | 6 | 7 | 12> = [];

  for (let index = 0; index < items.length; index += 2) {
    const first = items[index];
    const second = items[index + 1];

    if (!second) {
      spans.push(12);
      continue;
    }

    const firstLength = String(first?.title || "").trim().length;
    const secondLength = String(second?.title || "").trim().length;

    if (Math.min(firstLength, secondLength) >= 34 && Math.abs(firstLength - secondLength) < 16) {
      spans.push(6, 6);
      continue;
    }

    if (firstLength > secondLength) {
      spans.push(7, 5);
    } else if (secondLength > firstLength) {
      spans.push(5, 7);
    } else {
      const rowIndex = index / 2;
      spans.push(rowIndex % 2 === 0 ? 7 : 5, rowIndex % 2 === 0 ? 5 : 7);
    }
  }

  return spans;
}

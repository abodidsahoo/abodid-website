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

export type AdaptiveCardSpan = 5 | 6 | 7 | 12;

/**
 * Compute adaptive 12-column desktop spans matching the Lab page's balanced proportions:
 * - Paired rows start with 7+5, follow with 6+6 (50/50), then alternate to 5+7.
 * - Video-preferred cards take the wider 7-col slot (or 6+6 when paired together).
 * - Any single leftover card (odd total, or 1 card total) spans the full 12 columns.
 */
export function computeAdaptiveRowSpans(
  items: ReadonlyArray<{ title?: string | null; section?: string | null; preferWide?: boolean }>,
): AdaptiveCardSpan[] {
  const rows: Array<{
    pair: [AdaptiveCardSpan, AdaptiveCardSpan] | [12];
    lockedByMedia: boolean;
  }> = [];
  const patternCycle: ReadonlyArray<[AdaptiveCardSpan, AdaptiveCardSpan]> = [
    [7, 5],
    [6, 6],
    [5, 7],
  ];

  for (let index = 0; index < items.length; index += 2) {
    const first = items[index];
    const second = items[index + 1];

    if (!second) {
      rows.push({ pair: [12], lockedByMedia: false });
      continue;
    }

    const firstWide = Boolean(first?.preferWide);
    const secondWide = Boolean(second?.preferWide);
    const firstLength = String(first?.title || "").trim().length;
    const secondLength = String(second?.title || "").trim().length;
    const diff = firstLength - secondLength;

    let pair: [AdaptiveCardSpan, AdaptiveCardSpan];
    let lockedByMedia = false;

    if (firstWide && !secondWide) {
      pair = [7, 5];
      lockedByMedia = true;
    } else if (secondWide && !firstWide) {
      pair = [5, 7];
      lockedByMedia = true;
    } else if (firstWide && secondWide) {
      pair = [6, 6];
      lockedByMedia = true;
    } else if (diff >= 14) {
      pair = [7, 5];
    } else if (diff <= -14) {
      pair = [5, 7];
    } else if (Math.abs(diff) <= 5 && (index / 2) % 2 === 1) {
      pair = [6, 6];
    } else {
      pair = [...patternCycle[(index / 2) % patternCycle.length]] as [AdaptiveCardSpan, AdaptiveCardSpan];
    }

    const rowNumber = index / 2;
    const prev = rows[rows.length - 1];
    const beforePrev = rows[rows.length - 2];

    // Desired editorial rhythm starting with 7+5 -> 6+6 -> 5+7.
    const shouldInsertBalancedRow =
      rowNumber % 3 === 1 &&
      prev &&
      prev.pair.length === 2 &&
      ((prev.pair[0] === 7 && prev.pair[1] === 5) || (prev.pair[0] === 5 && prev.pair[1] === 7));

    if (shouldInsertBalancedRow) {
      pair = [6, 6];
    } else {
      const usedBothSplits =
        prev &&
        beforePrev &&
        prev.pair.length === 2 &&
        beforePrev.pair.length === 2 &&
        ((prev.pair[0] === 5 && prev.pair[1] === 7 && beforePrev.pair[0] === 7 && beforePrev.pair[1] === 5) ||
          (prev.pair[0] === 7 && prev.pair[1] === 5 && beforePrev.pair[0] === 5 && beforePrev.pair[1] === 7));

      if (usedBothSplits) {
        pair = [6, 6];
      } else if (prev && prev.pair.length === 2 && prev.pair[0] === pair[0] && prev.pair[1] === pair[1]) {
        if (!lockedByMedia) {
          if (pair[0] === 7 && pair[1] === 5) pair = [5, 7];
          else if (pair[0] === 5 && pair[1] === 7) pair = [7, 5];
          else pair = [5, 7];
        } else if (!prev.lockedByMedia) {
          prev.pair = prev.pair[0] === 5 ? [7, 5] : prev.pair[0] === 7 ? [5, 7] : [7, 5];
          if (
            beforePrev &&
            beforePrev.pair.length === 2 &&
            beforePrev.pair[0] === prev.pair[0] &&
            beforePrev.pair[1] === prev.pair[1]
          ) {
            prev.pair = [6, 6];
          }
        }
      }
    }

    rows.push({ pair, lockedByMedia });
  }

  return rows.flatMap((row) => row.pair);
}

/**
 * Reorder cards gently (preserving order within image cards and within video cards)
 * so two video-driven cards don't end up side-by-side in the same row, and
 * paired rows alternate which side holds the video card (4+8, 8+4, 4+8, ...).
 */
export function orderCardsForMixedMedia<T>(
  items: ReadonlyArray<T>,
  isVideo: (item: T) => boolean,
): T[] {
  const images = items.filter((item) => !isVideo(item));
  const videos = items.filter((item) => isVideo(item));

  if (videos.length < 2 || images.length === 0) {
    return [...items];
  }

  const ordered: T[] = [];
  let rowIndex = 0;

  while (images.length > 0 && videos.length > 0) {
    const img = images.shift()!;
    const vid = videos.shift()!;
    // Start with video left (8+4), then keep balanced middle row (6+6), then image left (4+8).
    if (rowIndex % 3 === 2) {
      ordered.push(img, vid);
    } else {
      ordered.push(vid, img);
    }
    rowIndex += 1;
  }

  ordered.push(...images, ...videos);
  return ordered;
}

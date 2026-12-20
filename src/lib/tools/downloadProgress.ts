/** A monotonic, weighted download meter. Totals may be estimates supplied by yt-dlp. */
export function downloadMeter(expected: number[]) {
  const fallback = expected.filter(n => n > 0).reduce((a,b)=>a+b,0) / Math.max(1,expected.filter(n=>n>0).length) || 1;
  const weights = expected.map(n=>n>0?n:fallback);
  const entries = new Map<string, { fraction: number; bytes: number }>();
  let maximum = 0;
  return (progress: Record<string, any>) => {
    const filename = String(progress.filename || 'stream');
    const previous = entries.get(filename) || { fraction: 0, bytes: 0 };
    const total = Number(progress.total_bytes || progress.total_bytes_estimate || 0);
    const bytes = Math.max(previous.bytes, Number(progress.downloaded_bytes || 0));
    const known = total > 0 || progress.status === 'finished';
    const fraction = progress.status === 'finished' ? 1 : total > 0 ? Math.min(0.999, bytes / total) : previous.fraction;
    entries.set(filename,{ fraction: Math.max(previous.fraction,fraction),bytes });
    const values=[...entries.values()];
    const denominator=weights.reduce((a,b)=>a+b,0) || values.length || 1;
    maximum=Math.max(maximum,Math.min(1,values.reduce((sum,value,index)=>sum+value.fraction*(weights[index]||fallback),0)/denominator));
    return { fraction: maximum, known, bytes: values.reduce((sum,value)=>sum+value.bytes,0), speed: Number(progress.speed)||0,
      finished: values.length >= weights.length && values.every(value=>value.fraction===1) };
  };
}

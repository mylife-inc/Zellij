/** Numbered template areas must be contiguous rectangles. A view can
 * span multiple tracks, but each picture appears only once in the DOM. */
export function viewAreas(areas: string, count: number) {
  const rows = areas.split('/').map(row => row.trim().split(/\s+/));
  if (rows.length > 9 || rows[0]!.length > 9 ||
    rows.some(row => row.length !== rows[0]!.length || row.some(n => !/^[1-9]$/.test(n) || Number(n) > count))) return;
  for (let n = 1; n <= count; n++) {
    const cells = rows.flatMap((row, y) => row.flatMap((value, x) => Number(value) === n ? [{ x, y }] : []));
    if (!cells.length) return;
    const xs = cells.map(c => c.x), ys = cells.map(c => c.y);
    const width = Math.max(...xs) - Math.min(...xs) + 1;
    const height = Math.max(...ys) - Math.min(...ys) + 1;
    if (width * height !== cells.length) return;
  }
  return {
    gridTemplateAreas: rows.map(row => '"' + row.map(n => 'v' + n).join(' ') + '"').join(' '),
    gridTemplateColumns: 'repeat(' + rows[0]!.length + ',minmax(0,1fr))',
  };
}

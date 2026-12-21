/** Plain-data contract shared by the source validator and the enhanced table. */
export interface Measurement {
  first: string;
  second: string;
  values: string[];
}

export interface ComparisonData {
  labels: string[];
  rows: Measurement[];
  maximum: number;
}

export function comparisonData(matrix: string[][], fail: (row: number, reason: string) => never): ComparisonData {
  const labels = matrix[0] ?? [];
  if (labels.length < 3 || labels.some(label => !label) || new Set(labels).size !== labels.length) {
    fail(0, 'Use two distinct choice headings and at least one named measurement. Headings must be unique.');
  }
  if (matrix.length < 2) fail(0, 'Add a data row to the benchmark.');
  const keys = new Set<string>();
  let maximum = 0;
  const rows = matrix.slice(1).map((cells, index) => {
    const [first, second, ...values] = cells;
    if (cells.length !== labels.length || !first || !second) {
      return fail(index + 1, 'Provide both choices and one value per measurement column.');
    }
    const key = JSON.stringify([first, second]);
    if (keys.has(key)) fail(index + 1, 'Duplicate combination of benchmark choices.');
    keys.add(key);
    for (const value of values) {
      if (!/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value))) {
        fail(index + 1, 'Use finite, nonnegative decimal measurements without units.');
      }
      maximum = Math.max(maximum, Number(value));
    }
    return { first, second, values };
  });
  return { labels, rows, maximum };
}

export function chooseMeasurement(data: ComparisonData, first: string, second: string) {
  const available = data.rows.filter(row => row.first === first);
  const current = available.find(row => row.second === second) ?? available[0]!;
  return { current, available };
}

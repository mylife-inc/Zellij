'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { chooseMeasurement, comparisonData, type ComparisonData } from './comparison-data';

/** The table is the sole source of values in every output. Enhance the
 * rendered GFM cells after hydration, leaving the full table for print. */
export function BenchmarkChart({ unit, views = 'bars', children }: { unit: string; views?: string; children: ReactNode }) {
  const source = useRef<HTMLDivElement>(null);
  const [selected, select] = useState<{ data: ComparisonData; first: string; second: string }>();
  const [all, showTable] = useState(false);
  useEffect(() => {
    const table = source.current?.querySelector('table');
    if (!table) return;
    const matrix = Array.from(table.rows, row => Array.from(row.cells, cell => (cell.textContent ?? '').trim()));
    try {
      const data = comparisonData(matrix, (_, error) => { throw new Error(error); });
      const { first, second } = data.rows[0]!;
      select({ data, first, second });
    } catch {
      // If a host has changed the cells, keep the complete table readable.
      select(undefined);
    }
  }, [children]);

  const data = selected?.data;
  const choice = selected && chooseMeasurement(selected.data, selected.first, selected.second);
  return (
    <div className="zs-benchmark">
      {data && choice && <div className="zs-controls">
        <label>{data.labels[0]}
          <select value={choice.current.first} onChange={event => {
            const { first, second } = chooseMeasurement(data, event.target.value, choice.current.second).current;
            select({ data, first, second });
          }}>
            {Array.from(new Set(data.rows.map(row => row.first)), name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label>{data.labels[1]}
          <select value={choice.current.second} onChange={event => select({
            data, first: choice.current.first, second: event.target.value,
          })}>
            {choice.available.map(row => <option key={row.second}>{row.second}</option>)}
          </select>
        </label>
        <button type="button" aria-pressed={all} onClick={() => showTable(!all)}>All values</button>
      </div>}
      {data && choice && <div className="zs-bars" aria-live="polite" aria-atomic="true">
        <p>{choice.current.first} · {choice.current.second}</p>
        {views.split('|').map((view, i) => {
          const [kind, fields] = view.split(':');
          const indexes = fields ? fields.split(',').map(Number) : choice.current.values.map((_, index) => index);
          if (kind === 'facts') return <dl className="zs-facts" key={i}>
            {indexes.map(index => <div key={index}>
              <dt>{data.labels[index + 2]}</dt><dd>{choice.current.values[index]} {unit}</dd>
            </div>)}
          </dl>;
          return <div className="zs-series" key={i}>{indexes.map(index => {
            const value = choice.current.values[index]!;
            return <div className="zs-bar" key={index}>
              <span>{data.labels[index + 2]}</span>
              <strong>{value} {unit}</strong>
              <div aria-hidden="true"><span style={{ width: (data.maximum ? Number(value) / data.maximum * 100 : 0) + '%' }} /></div>
            </div>;
          })}</div>;
        })}
      </div>}
      <div className="zs-table" ref={source} data-collapsed={Boolean(data && !all)}
        role="region" aria-label={'All measurements in ' + unit} tabIndex={0}>
        <p>All measurements in {unit}</p>
        {children}
      </div>
    </div>
  );
}

'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

export type ModelRow = ReactNode[];

/** Keep omitted values in the document so print and no-JS include every
 * model. React owns cell order, including links and inline formatting. */
export function ModelTable({ names, count, label, groups }: {
  names: string[]; count: number; label: string; groups: { heading: ReactNode; rows: ModelRow[] }[];
}) {
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(() => Array.from({ length: count }, (_, i) => i));
  useEffect(() => { setReady(true); }, []);
  const all = names.map((_, i) => i);
  const order = ready ? [...visible, ...all.filter(i => !visible.includes(i))] : all;
  return <div className="zs-models">
    {ready && names.length > count && <div role="group" aria-label={label} className="zs-pickers">
      {visible.map((model, i) => <label className="zs-picker" key={i}>Model {i + 1}
        <select value={model} onChange={e => {
          const next = [...visible];
          next[i] = Number(e.target.value);
          setVisible(next);
        }}>
          {names.map((name, index) => <option key={index} value={index} disabled={index !== model && visible.includes(index)}>{name}</option>)}
        </select>
      </label>)}
    </div>}
    {groups.map(({ heading, rows }, i) => <div key={i} className="zs-model-group">
      {heading}
      <div className="zs-table" tabIndex={0} role="region" aria-label={label}>
        <table>
          <thead><tr><th scope="col">{rows[0]![0]}</th>{order.map((index, rank) =>
            <th key={index} scope="col" data-omitted={ready && rank >= count}>{rows[0]![index + 1]}</th>)}</tr></thead>
          <tbody>{rows.slice(1).map((row, rowIndex) => <tr key={rowIndex}>
            <th scope="row">{row[0]}</th>
            {order.map((index, rank) => <td key={index} data-omitted={ready && rank >= count}>{row[index + 1]}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </div>)}
  </div>;
}

export function ImageWipe({ label, position, children }: { label: string; position: string; children: ReactNode }) {
  const [value, setValue] = useState(parseFloat(position));
  const [compatible, setCompatible] = useState<boolean>();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frames = Array.from(ref.current?.querySelectorAll('img') ?? []);
    const check = () => {
      if (frames.length !== 2 || !frames.every(image => image.complete)) return;
      const [first, second] = frames;
      setCompatible(Boolean(first!.naturalWidth && second!.naturalWidth &&
        first!.naturalWidth * second!.naturalHeight === first!.naturalHeight * second!.naturalWidth));
    };
    frames.forEach(img => { img.addEventListener('load', check); img.addEventListener('error', check); });
    check();
    return () => frames.forEach(img => { img.removeEventListener('load', check); img.removeEventListener('error', check); });
  }, [children]);
  return <div className="zs-wipe" style={{ '--zs-position': value + '%' } as CSSProperties}>
    <div ref={ref} className="zs-pair" data-ready={compatible}>{children}</div>
    {compatible === false && <p>Comparison needs two images with matching proportions. Showing both separately.</p>}
    {compatible && <div className="zs-slider">
      <button type="button" onClick={() => setValue(0)}>Before</button>
      <input type="range" min={0} max={100} value={value} onChange={event => setValue(Number(event.target.value))}
        aria-label={decodeURIComponent(label)} aria-valuetext={value + '% after'} />
      <button type="button" onClick={() => setValue(100)}>After</button>
    </div>}
  </div>;
}

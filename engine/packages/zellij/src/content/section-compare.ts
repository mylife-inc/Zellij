import type { Block, Settings } from './section-blocks';
import { markdown, splitPanels, takePictures, nonempty, type RenderItem } from './section-panels';

export function comparisonSource(block: Block, settings: Settings, render: RenderItem) {
  const { intro, panels, label } = splitPanels(block);
  if (block.variant === 'wipe') {
    const [a, b, ...other] = takePictures(intro);
    if (panels.length || !a || !b || other.length) return block.line.fail('Provide two labelled images for a wipe comparison.');
    return [...intro.map(render), '<ImageWipe label="' + label + '" position="' + settings.position + '">',
      '<div>', a.source, '</div>', '<div>', b.source, '</div>', '</ImageWipe>'];
  }
  const count = Number(settings.columns);
  if (count !== 2 && count !== 3) block.line.fail('Display two or three model columns.');
  if (!panels.length) block.line.fail('Introduce each comparison table with a group heading.');
  let names: string[] | undefined;
  const tables = panels.flatMap(({ heading, items }) => {
    const lines = items.filter(nonempty);
    const tree = markdown.parse(lines.map(item => {
      if (item.kind !== 'text' || !item.text.trim().startsWith('|')) return item.line.fail('Use a single pipe table per comparison group.');
      return item.text;
    }).join('\n'));
    const table = tree.children[0];
    if (tree.children.length !== 1 || table?.type !== 'table' || table.children.length < 2) {
      return heading.line.fail('A comparison group requires a table with data.');
    }
    const labels = table.children[0]!.children.slice(1).map(cell => {
      const text = cell.children[0];
      if (text?.type !== 'text' || cell.children.length !== 1 || /[{}<>]/.test(text.value)) {
        return heading.line.fail('Use plain model names.');
      }
      return text.value.trim();
    });
    if (labels.some(label => !label) || labels.length < count || new Set(labels).size !== labels.length) {
      heading.line.fail('Use enough distinct model names to fill all columns.');
    }
    names ??= labels;
    if (JSON.stringify(names) !== JSON.stringify(labels)) heading.line.fail('Use the same models in the same order in every group.');
    for (const row of table.children) {
      if (row.children.length !== labels.length + 1 || !row.children[0]?.children.length) {
        lines[row.position!.start.line - 1]!.line.fail('Provide a row label and one cell per model.');
      }
    }
    return [render(heading), '', ...items.map(render), ''];
  });
  return [...intro.map(render), '<ModelColumns count="' + count + '" names="' + encodeURIComponent(JSON.stringify(names)) + '" label="' + label + '">', ...tables, '</ModelColumns>'];
}

import type { DefaultTreeAdapterTypes } from 'parse5';
import { parseFragment } from 'parse5';

export type PlayerStep
  = | { kind: 'display'; selector: string; value: string }
    | { kind: 'rate'; selector: string; value: number }
    | { kind: 'pip'; selector: string };

const STATEMENT = /^document\.querySelector\((["'])(.+?)\1\)\.(?:style\.display\s*=\s*'([\w-]+)'|playbackRate\s*=\s*'([\d.]+)'|(requestPictureInPicture)\(\))$/;

/** Reads the statements @minpluto/zorn writes in `onclick`. Anything else throws, which fails the build. */
export function parsePlayerAction(code: string): PlayerStep[] {
  return code.split(';').map((statement) => statement.trim()).filter(Boolean).map((statement) => {
    const match = statement.match(STATEMENT);
    if (!match)
      throw new Error(`Unknown video player action: ${statement}`);
    const [, , selector, display, rate] = match;
    if (display)
      return { kind: 'display', selector, value: display };
    if (rate)
      return { kind: 'rate', selector, value: Number(rate) };
    return { kind: 'pip', selector };
  });
}

function collectElements(nodes: DefaultTreeAdapterTypes.ChildNode[]): DefaultTreeAdapterTypes.Element[] {
  return nodes.flatMap((node) => 'tagName' in node ? [node, ...collectElements(node.childNodes)] : []);
}

/** Replaces each `onclick` with `data-player-action`, which ZornActions.astro runs from a script. */
export function moveClickHandlersToData(html: string) {
  const edits = collectElements(parseFragment(html, { sourceCodeLocationInfo: true }).childNodes).flatMap((element) => {
    const location = element.sourceCodeLocation?.attrs?.onclick;
    const code = element.attrs.find(({ name }) => name === 'onclick')?.value;
    if (!location || code === undefined)
      return [];
    const value = JSON.stringify(parsePlayerAction(code)).replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    return [{ start: location.startOffset, end: location.endOffset, text: `data-player-action="${value}"` }];
  });

  return edits
    .sort((a, b) => b.start - a.start)
    .reduce((result, { start, end, text }) => result.slice(0, start) + text + result.slice(end), html);
}

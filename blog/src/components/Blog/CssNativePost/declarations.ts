export interface ParsedDeclarations {
  accepted: string[];
  rejected: string[];
}

export type SupportsFn = (property: string, value: string) => boolean;

function browserSupports(property: string, value: string): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function')
    return true;
  try {
    return CSS.supports(property, value);
  }
  catch {
    return false;
  }
}

/**
 * Turns free text into a list of `property: value` declarations.
 * Braces, angle brackets and comments are removed so the text can never close the rule it is
 * injected into. Each declaration is checked with `CSS.supports` when a browser is available.
 */
export function parseDeclarations(input: string, supports: SupportsFn = browserSupports): ParsedDeclarations {
  const cleaned = input
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/[{}<>]/g, '')
    .replace(/@[a-z-]+/gi, '');
  const accepted: string[] = [];
  const rejected: string[] = [];

  for (const chunk of cleaned.split(/[;\n]/)) {
    const text = chunk.trim();
    if (!text)
      continue;
    const colon = text.indexOf(':');
    if (colon <= 0) {
      rejected.push(text);
      continue;
    }
    const property = text.slice(0, colon).trim();
    const value = text.slice(colon + 1).trim().replace(/\s*!important$/i, '');
    if (!/^(?:--)?[a-z][\w-]*$/i.test(property) || !value) {
      rejected.push(text);
      continue;
    }
    const important = /!important\s*$/i.test(text) ? ' !important' : '';
    if (property.startsWith('--') || supports(property, value))
      accepted.push(`${property}: ${value}${important}`);
    else
      rejected.push(text);
  }
  return { accepted, rejected };
}

/** Wraps accepted declarations into one rule, or returns an empty string. */
export function extraRule(selector: string, declarations: string[]): string {
  if (declarations.length === 0)
    return '';
  return `\n${selector} {\n${declarations.map((line) => `  ${line};`).join('\n')}\n}`;
}

import { describe, expect, it } from 'vitest';
import { extraRule, parseDeclarations } from './declarations';

const allowColors = (property: string) => ['color', 'background', 'opacity'].includes(property);

describe('parseDeclarations', () => {
  it('splits on semicolons and newlines and trims whitespace', () => {
    const result = parseDeclarations('color: red;\n  opacity : .5 ;background: blue', allowColors);
    expect(result.accepted).toEqual(['color: red', 'opacity: .5', 'background: blue']);
    expect(result.rejected).toEqual([]);
  });

  it('rejects unsupported properties and malformed lines', () => {
    const result = parseDeclarations('color: red; nonsense: 1; just text; : 3', allowColors);
    expect(result.accepted).toEqual(['color: red']);
    expect(result.rejected).toEqual(['nonsense: 1', 'just text', ': 3']);
  });

  it('can never escape the rule it is injected into', () => {
    const result = parseDeclarations('color: red; } body { display: none', allowColors);
    expect(result.accepted.join(' ')).not.toContain('}');
    expect(result.accepted.join(' ')).not.toContain('{');
    expect(result.accepted).toEqual(['color: red']);
    expect(result.rejected).toEqual(['body  display: none']);
  });

  it('drops comments and at-rules, keeps custom properties and !important', () => {
    const result = parseDeclarations('/* note */ --gap: 8px; color: red !important; @import url(x)', allowColors);
    expect(result.accepted).toEqual(['--gap: 8px', 'color: red !important']);
  });
});

describe('extraRule', () => {
  it('returns an empty string without declarations', () => {
    expect(extraRule('.a', [])).toBe('');
  });

  it('serialises one rule', () => {
    expect(extraRule('[data-lab="x"] .a', ['color: red', 'opacity: .5'])).toBe('\n[data-lab="x"] .a {\n  color: red;\n  opacity: .5;\n}');
  });
});

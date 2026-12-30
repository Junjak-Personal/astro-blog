import type { CellScalar } from './formula';
import { describe, expect, it } from 'vitest';
import {
  cellKey,

  collectRefs,
  evaluate,
  formatNumber,
  FormulaEvalError,
  FormulaSyntaxError,
  parseCellKey,
  parseFormula,
} from './formula';

const grid: Record<string, CellScalar> = {
  A1: 10,
  A2: 20,
  A3: 30,
  A4: null,
  B1: 'label',
  B2: 4,
};

function run(source: string): number {
  return evaluate(parseFormula(source), (ref) => {
    const key = cellKey(ref);
    return key in grid ? grid[key] : null;
  });
}

describe('formula parser', () => {
  it('respects operator precedence and associativity', () => {
    expect(run('1+2*3')).toBe(7);
    expect(run('(1+2)*3')).toBe(9);
    expect(run('10-4-3')).toBe(3);
    expect(run('100/10/5')).toBe(2);
    expect(run('2*3+4*5')).toBe(26);
  });

  it('supports unary signs, decimals and whitespace', () => {
    expect(run('-3+5')).toBe(2);
    expect(run('--3')).toBe(3);
    expect(run('+4')).toBe(4);
    expect(run('-(2+3)*2')).toBe(-10);
    expect(run('  1.5 * 2 ')).toBe(3);
    expect(run('.5+.25')).toBe(0.75);
  });

  it('reads cell references case-insensitively and treats empty cells as zero', () => {
    expect(run('A1+A2')).toBe(30);
    expect(run('a1*b2')).toBe(40);
    expect(run('A4+1')).toBe(1);
    expect(run('Z9+1')).toBe(1);
  });

  it('applies SUM, AVG, MIN and MAX to ranges and mixed arguments', () => {
    expect(run('SUM(A1:A3)')).toBe(60);
    expect(run('AVG(A1:A3)')).toBe(20);
    expect(run('MIN(A1:A3)')).toBe(10);
    expect(run('MAX(A1:A3)')).toBe(30);
    expect(run('sum(A1:A4)')).toBe(60);
    expect(run('SUM(A1:A2, 5, B2)')).toBe(39);
    expect(run('SUM(A1:B2)')).toBe(34);
    expect(run('MAX(A3:A1)')).toBe(30);
    expect(run('SUM(A1:A3)/3')).toBe(20);
  });

  it('skips text and empty cells inside a range but not in arithmetic', () => {
    expect(run('SUM(A1:B1)')).toBe(10);
    expect(() => run('B1+1')).toThrow(FormulaEvalError);
  });

  it('reports evaluation errors', () => {
    expect(() => run('1/0')).toThrow(FormulaEvalError);
    expect(() => run('A1/(A1-10)')).toThrow(FormulaEvalError);
    expect(() => run('AVG(A4:A4)')).toThrow(FormulaEvalError);
    expect(run('MIN(A4:A4)')).toBe(0);
  });

  it('rejects malformed input and anything that is not the grammar', () => {
    for (const source of ['', '1+', '(1', '1)', '2 $ 3', 'FOO(1)', 'SUM()', 'A1:A3', 'A1 A2', 'SUM(A1:)', '1..2', 'Hello']) {
      expect(() => parseFormula(source), source).toThrow(FormulaSyntaxError);
    }
  });

  it('never executes script-like input', () => {
    const globals = globalThis as { __pwned?: boolean };
    // The template-literal lookalike is deliberate: it must be rejected, not evaluated.
    // eslint-disable-next-line no-template-curly-in-string
    for (const source of ['alert(1)', 'globalThis.__pwned = true', 'constructor.constructor("x")()', '[].map', '`${1}`']) {
      expect(() => parseFormula(source)).toThrow(FormulaSyntaxError);
    }
    expect(globals.__pwned).toBeUndefined();
  });

  it('limits nesting depth', () => {
    expect(() => parseFormula(`${'('.repeat(200)}1${')'.repeat(200)}`)).toThrow(FormulaSyntaxError);
    expect(run(`${'('.repeat(20)}1${')'.repeat(20)}`)).toBe(1);
  });
});

describe('formula helpers', () => {
  it('collects references once, in first-use order, with ranges expanded', () => {
    const refs = collectRefs(parseFormula('A1+SUM(A1:A3)*B2'));
    expect(refs.map(cellKey)).toEqual(['A1', 'A2', 'A3', 'B2']);
  });

  it('round-trips cell keys', () => {
    expect(parseCellKey('C7')).toEqual({ col: 2, row: 6 });
    expect(cellKey({ col: 5, row: 7 })).toBe('F8');
    expect(parseCellKey('7C')).toBeNull();
    expect(parseCellKey('A0')).toBeNull();
  });

  it('formats numbers compactly', () => {
    expect(formatNumber(12)).toBe('12');
    expect(formatNumber(1 / 3)).toBe('0.3333');
    expect(formatNumber(2.5)).toBe('2.5');
  });
});

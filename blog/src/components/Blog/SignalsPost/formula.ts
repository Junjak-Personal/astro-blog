/**
 * formula: a recursive-descent parser and evaluator for the mini spreadsheet.
 *
 *   expr    := term (('+' | '-') term)*
 *   term    := unary (('*' | '/') unary)*
 *   unary   := ('-' | '+') unary | primary
 *   primary := NUMBER | CELL | FUNC '(' arg (',' arg)* ')' | '(' expr ')'
 *   arg     := CELL ':' CELL | expr
 *
 * There is no `eval` and no `new Function`: the source text is turned into a small AST that
 * only the evaluator below can walk, so a formula can never run arbitrary code.
 */

export type FunctionName = 'SUM' | 'AVG' | 'MIN' | 'MAX';

export interface CellRef {
  col: number;
  row: number;
}

export type RangeNode = { t: 'range'; from: CellRef; to: CellRef };

export type Ast
  = | { t: 'num'; value: number }
    | { t: 'ref'; ref: CellRef }
    | { t: 'unary'; op: '-' | '+'; arg: Ast }
    | { t: 'bin'; op: '+' | '-' | '*' | '/'; left: Ast; right: Ast }
    | { t: 'call'; fn: FunctionName; args: (Ast | RangeNode)[] };

export class FormulaSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FormulaSyntaxError';
  }
}

export class FormulaEvalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FormulaEvalError';
  }
}

/** What a cell reference resolves to: a number, a text label or an empty cell. */
export type CellScalar = number | string | null;

const FUNCTIONS: readonly FunctionName[] = ['SUM', 'AVG', 'MIN', 'MAX'];
const MAX_DEPTH = 48;

type Token
  = | { k: 'num'; value: number }
    | { k: 'ident'; text: string }
    | { k: 'op'; text: '+' | '-' | '*' | '/' | '(' | ')' | ',' | ':' }
    | { k: 'end' };

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (char === ' ' || char === '\t') {
      index += 1;
      continue;
    }
    if (/\d|\./.test(char)) {
      const match = /^(?:\d+\.?\d*|\.\d+)/.exec(source.slice(index));
      if (!match)
        throw new FormulaSyntaxError(`Unexpected "${char}"`);
      tokens.push({ k: 'num', value: Number(match[0]) });
      index += match[0].length;
      continue;
    }
    if (/[A-Z]/i.test(char)) {
      const match = /^[A-Z]\w*/i.exec(source.slice(index));
      const text = match ? match[0] : char;
      tokens.push({ k: 'ident', text });
      index += text.length;
      continue;
    }
    if ('+-*/(),:'.includes(char)) {
      tokens.push({ k: 'op', text: char as '+' | '-' | '*' | '/' | '(' | ')' | ',' | ':' });
      index += 1;
      continue;
    }
    throw new FormulaSyntaxError(`Unexpected "${char}"`);
  }
  tokens.push({ k: 'end' });
  return tokens;
}

export function columnLabel(col: number): string {
  return String.fromCharCode(65 + col);
}

export function cellKey(ref: CellRef): string {
  return `${columnLabel(ref.col)}${ref.row + 1}`;
}

export function parseCellKey(text: string): CellRef | null {
  const match = /^([A-Z])(\d{1,3})$/i.exec(text);
  if (!match)
    return null;
  const row = Number(match[2]) - 1;
  if (row < 0)
    return null;
  return { col: match[1].toUpperCase().charCodeAt(0) - 65, row };
}

class Parser {
  private position = 0;
  private depth = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): Ast {
    const ast = this.expression();
    if (this.peek().k !== 'end')
      throw new FormulaSyntaxError('Unexpected token after expression');
    return ast;
  }

  private peek(): Token {
    return this.tokens[this.position];
  }

  private next(): Token {
    const token = this.tokens[this.position];
    this.position += 1;
    return token;
  }

  private isOp(text: string): boolean {
    const token = this.peek();
    return token.k === 'op' && token.text === text;
  }

  private expect(text: string): void {
    if (!this.isOp(text))
      throw new FormulaSyntaxError(`Expected "${text}"`);
    this.position += 1;
  }

  private enter(): void {
    this.depth += 1;
    if (this.depth > MAX_DEPTH)
      throw new FormulaSyntaxError('Expression is nested too deeply');
  }

  private expression(): Ast {
    this.enter();
    let left = this.term();
    while (this.isOp('+') || this.isOp('-')) {
      const op = (this.next() as { k: 'op'; text: '+' | '-' }).text;
      left = { t: 'bin', op, left, right: this.term() };
    }
    this.depth -= 1;
    return left;
  }

  private term(): Ast {
    let left = this.unary();
    while (this.isOp('*') || this.isOp('/')) {
      const op = (this.next() as { k: 'op'; text: '*' | '/' }).text;
      left = { t: 'bin', op, left, right: this.unary() };
    }
    return left;
  }

  private unary(): Ast {
    if (this.isOp('-') || this.isOp('+')) {
      const op = (this.next() as { k: 'op'; text: '-' | '+' }).text;
      this.enter();
      const arg = this.unary();
      this.depth -= 1;
      return { t: 'unary', op, arg };
    }
    return this.primary();
  }

  private primary(): Ast {
    const token = this.next();
    if (token.k === 'num')
      return { t: 'num', value: token.value };
    if (token.k === 'op' && token.text === '(') {
      const inner = this.expression();
      this.expect(')');
      return inner;
    }
    if (token.k === 'ident') {
      if (this.isOp('('))
        return this.call(token.text);
      const ref = parseCellKey(token.text);
      if (!ref)
        throw new FormulaSyntaxError(`Unknown name "${token.text}"`);
      if (this.isOp(':'))
        throw new FormulaSyntaxError('A range is only valid inside a function');
      return { t: 'ref', ref };
    }
    throw new FormulaSyntaxError('Unexpected end of formula');
  }

  private call(rawName: string): Ast {
    const name = rawName.toUpperCase();
    if (!FUNCTIONS.includes(name as FunctionName))
      throw new FormulaSyntaxError(`Unknown function ${rawName}`);
    this.expect('(');
    const args: (Ast | RangeNode)[] = [];
    if (this.isOp(')'))
      throw new FormulaSyntaxError(`${name} needs at least one argument`);
    do {
      args.push(this.argument());
      if (!this.isOp(','))
        break;
      this.position += 1;
    } while (true);
    this.expect(')');
    return { t: 'call', fn: name as FunctionName, args };
  }

  private argument(): Ast | RangeNode {
    const token = this.peek();
    const after = this.tokens[this.position + 1];
    if (token.k === 'ident' && after.k === 'op' && after.text === ':') {
      const from = parseCellKey(token.text);
      this.position += 2;
      const endToken = this.next();
      const to = endToken.k === 'ident' ? parseCellKey(endToken.text) : null;
      if (!from || !to)
        throw new FormulaSyntaxError('Invalid range');
      return { t: 'range', from, to };
    }
    return this.expression();
  }
}

/** Parses the text after the leading "=". Throws FormulaSyntaxError on bad input. */
export function parseFormula(source: string): Ast {
  return new Parser(tokenize(source)).parse();
}

export function expandRange(range: RangeNode): CellRef[] {
  const rowStart = Math.min(range.from.row, range.to.row);
  const rowEnd = Math.max(range.from.row, range.to.row);
  const colStart = Math.min(range.from.col, range.to.col);
  const colEnd = Math.max(range.from.col, range.to.col);
  const refs: CellRef[] = [];
  for (let col = colStart; col <= colEnd; col++) {
    for (let row = rowStart; row <= rowEnd; row++)
      refs.push({ col, row });
  }
  return refs;
}

/** Every cell the formula can read, in first-use order and without duplicates. */
export function collectRefs(ast: Ast): CellRef[] {
  const seen = new Set<string>();
  const refs: CellRef[] = [];
  const add = (ref: CellRef): void => {
    const key = cellKey(ref);
    if (!seen.has(key)) {
      seen.add(key);
      refs.push(ref);
    }
  };
  const visit = (node: Ast | RangeNode): void => {
    switch (node.t) {
      case 'ref':
        add(node.ref);
        break;
      case 'range':
        expandRange(node).forEach(add);
        break;
      case 'unary':
        visit(node.arg);
        break;
      case 'bin':
        visit(node.left);
        visit(node.right);
        break;
      case 'call':
        node.args.forEach(visit);
        break;
      case 'num':
        break;
    }
  };
  visit(ast);
  return refs;
}

function finite(value: number): number {
  if (!Number.isFinite(value))
    throw new FormulaEvalError('Result is not finite');
  return value;
}

/**
 * Evaluates an AST. `resolve` reads one cell; it may throw to propagate an error from that cell.
 * Arithmetic treats an empty cell as 0 and rejects text; range functions skip empty cells and text.
 */
export function evaluate(ast: Ast, resolve: (ref: CellRef) => CellScalar): number {
  const scalar = (ref: CellRef): number => {
    const value = resolve(ref);
    if (value === null)
      return 0;
    if (typeof value === 'string')
      throw new FormulaEvalError(`${cellKey(ref)} is text`);
    return value;
  };

  const numbersIn = (arg: Ast | RangeNode): number[] => {
    if (arg.t === 'range') {
      const numbers: number[] = [];
      for (const ref of expandRange(arg)) {
        const value = resolve(ref);
        if (typeof value === 'number')
          numbers.push(value);
      }
      return numbers;
    }
    return [run(arg)];
  };

  const run = (node: Ast): number => {
    switch (node.t) {
      case 'num':
        return node.value;
      case 'ref':
        return scalar(node.ref);
      case 'unary':
        return node.op === '-' ? -run(node.arg) : run(node.arg);
      case 'bin': {
        const left = run(node.left);
        const right = run(node.right);
        if (node.op === '+')
          return finite(left + right);
        if (node.op === '-')
          return finite(left - right);
        if (node.op === '*')
          return finite(left * right);
        if (right === 0)
          throw new FormulaEvalError('Division by zero');
        return finite(left / right);
      }
      case 'call': {
        const values = node.args.flatMap(numbersIn);
        switch (node.fn) {
          case 'SUM':
            return finite(values.reduce((total, value) => total + value, 0));
          case 'AVG':
            if (values.length === 0)
              throw new FormulaEvalError('AVG of nothing');
            return finite(values.reduce((total, value) => total + value, 0) / values.length);
          case 'MIN':
            return values.length === 0 ? 0 : Math.min(...values);
          case 'MAX':
            return values.length === 0 ? 0 : Math.max(...values);
        }
      }
    }
  };

  return run(ast);
}

export function formatNumber(value: number): string {
  if (Number.isInteger(value))
    return String(value);
  return String(Math.round(value * 10_000) / 10_000);
}

import type { Sheet } from './sheetModel';
import { describe, expect, it } from 'vitest';
import { allCellKeys, createSheet, DEFAULT_SHEET } from './sheetModel';

function readAll(sheet: Sheet): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of sheet.keys)
    out[key] = sheet.cell(key)?.view.peek().text ?? '';
  return out;
}

function recomputed(sheet: Sheet): string[] {
  return Object.keys(sheet.getCounts()).sort();
}

describe('sheetModel', () => {
  it('evaluates the default sheet', () => {
    const sheet = createSheet();
    const text = readAll(sheet);
    expect(text.A5).toBe('275');
    expect(text.A6).toBe('68.75');
    expect(text.A7).toBe('120');
    expect(text.A8).toBe('30');
    expect(text.B5).toBe('490');
    expect(text.B6).toBe('215');
    expect(text.C2).toBe('302.5');
    expect(text.C4).toBe('180');
    expect(text.D1).toBe('memo');
    expect(text.D2).toBe('517.5');
    expect(text.F2).toBe('19');
    expect(allCellKeys()).toHaveLength(48);
  });

  it('starts every cell with a zero recompute count', () => {
    expect(createSheet().getCounts()).toEqual({});
  });

  it('recomputes only the cells downstream of an edit', () => {
    const sheet = createSheet();
    sheet.setRaw('B1', '3');
    readAll(sheet);
    expect(recomputed(sheet)).toEqual(['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'D2']);
    expect(sheet.cell('B5')?.view.peek().text).toBe('735');
    expect(sheet.getCounts().E2).toBeUndefined();
    expect(sheet.getCounts().A5).toBeUndefined();
  });

  it('cuts off propagation when MAX and MIN keep their value', () => {
    const sheet = createSheet();
    sheet.setRaw('A2', '81');
    readAll(sheet);
    const counts = sheet.getCounts();
    expect(counts.A7).toBe(1);
    expect(counts.A8).toBe(1);
    expect(counts.C3).toBeUndefined();
    expect(counts.C4).toBeUndefined();
    expect(counts.A5).toBe(1);
  });

  it('shows #ERR for syntax errors, division by zero and text arithmetic', () => {
    const sheet = createSheet();
    sheet.setRaw('E1', '=1+');
    sheet.setRaw('F1', '=1/0');
    sheet.setRaw('D2', '=D1+1');
    const text = readAll(sheet);
    expect(text.E1).toBe('#ERR');
    expect(text.F1).toBe('#ERR');
    expect(text.D2).toBe('#ERR');
    expect(text.E2).toBe('#ERR');
    expect(text.F2).toBe('#ERR');
  });

  it('shows #CYCLE for every cell on a loop and for cells that read it, then recovers', () => {
    const sheet = createSheet();
    sheet.setRaw('A1', '=B1');
    sheet.setRaw('B1', '=A1');
    let text = readAll(sheet);
    expect(text.A1).toBe('#CYCLE');
    expect(text.B1).toBe('#CYCLE');
    expect(text.A5).toBe('#CYCLE');
    expect(text.E2).toBe('16');

    sheet.setRaw('B1', '2');
    text = readAll(sheet);
    expect(text.B1).toBe('2');
    expect(text.A1).toBe('2');
    expect(text.A5).toBe('157');
  });

  it('detects a self reference', () => {
    const sheet = createSheet();
    sheet.setRaw('E1', '=E1+1');
    expect(sheet.cell('E1')?.view.peek().text).toBe('#CYCLE');
  });

  it('reports out-of-range references as #ERR', () => {
    const sheet = createSheet();
    sheet.setRaw('E1', '=Z99');
    expect(sheet.cell('E1')?.view.peek().text).toBe('#ERR');
  });

  it('lists precedents and dependents for the dependency arrows', () => {
    const sheet = createSheet();
    expect(sheet.precedentsOf('A5')).toEqual(['A1', 'A2', 'A3', 'A4']);
    expect(sheet.precedentsOf('A1')).toEqual([]);
    expect(sheet.dependentsOf('B1')).toEqual(['B2', 'B3', 'B4']);
    expect(sheet.dependentsOf('C3')).toEqual(['C4']);
  });

  it('loads a whole sheet in one batch and notifies count listeners once', async () => {
    const sheet = createSheet();
    let notifications = 0;
    sheet.subscribeCounts(() => {
      notifications += 1;
    });
    sheet.loadAll({ ...DEFAULT_SHEET, A1: '1', A2: '2' });
    readAll(sheet);
    await Promise.resolve();
    expect(notifications).toBe(1);
    expect(sheet.cell('A5')?.view.peek().text).toBe('78');
  });
});

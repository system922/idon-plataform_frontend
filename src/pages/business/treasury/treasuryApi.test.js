import {
  buildConsolidatedRows,
  buildCountedByMethod,
} from './treasuryApi';

describe('buildConsolidatedRows', () => {
  it('groups payment methods into a single row per box', () => {
    const result = buildConsolidatedRows([
      {
        boxId: 'business-box',
        scopeType: 'business',
        name: 'Caja BUSINESS',
        reconciliation: {
          status: 'confirmed',
          periodFrom: '2026-12-01',
          periodTo: '2026-12-31',
        },
        methods: [
          {
            paymentMethod: 'cash',
            opening: 10,
            operatingIn: 100,
            operatingOut: 5,
            internalTransferIn: 20,
            internalTransferOut: 0,
            internalTransferNet: 20,
            expected: 125,
            counted: 125,
            difference: 0,
          },
          {
            paymentMethod: 'card',
            opening: 15,
            operatingIn: 40,
            operatingOut: 0,
            expected: 55,
            counted: 55,
            difference: 0,
          },
        ],
      },
    ]);

    const boxRows = result.rows.filter(row => row.rowType === 'box');
    expect(boxRows).toHaveLength(1);
    expect(boxRows[0]).toMatchObject({
      rowId: 'business-box',
      periodFrom: '2026-12-01',
      periodTo: '2026-12-31',
      opening: 25,
      operatingIn: 140,
      operatingOut: 5,
      expected: 180,
    });
    expect(boxRows[0].methods.map(method => method.paymentMethod)).toEqual([
      'cash',
      'card',
    ]);

    const filtered = buildConsolidatedRows([
      {
        boxId: 'business-box',
        scopeType: 'business',
        name: 'Caja BUSINESS',
        reconciliation: { status: 'confirmed' },
        methods: boxRows[0].methods,
      },
    ], 'cash');
    expect(filtered.rows[0].expected).toBe(125);
    expect(filtered.rows[0].methods.map(method => method.paymentMethod)).toEqual([
      'cash',
      'card',
    ]);
  });

  it('nets transfers in company totals and only includes counted totals when all boxes are confirmed', () => {
    const result = buildConsolidatedRows([
      {
        boxId: 'business-box',
        scopeType: 'business',
        name: 'Caja BUSINESS',
        reconciliation: { status: 'confirmed' },
        methods: [{
          paymentMethod: 'cash',
          opening: 10,
          income: 100,
          expense: 0,
          expected: 110,
          counted: 110,
          difference: 0,
        }],
      },
      {
        boxId: 'branch-box',
        scopeType: 'branch',
        branchName: 'Matriz',
        name: 'Caja Matriz',
        reconciliation: { status: 'confirmed' },
        methods: [{
          paymentMethod: 'cash',
          opening: 5,
          income: 0,
          expense: 100,
          expected: 5,
          counted: 5,
          difference: 0,
        }],
      },
    ], 'cash');

    expect(result.totals).toEqual({
      opening: 15,
      income: 100,
      expense: 100,
      operatingIn: 100,
      operatingOut: 100,
      internalTransferIn: 0,
      internalTransferOut: 0,
      internalTransferNet: 0,
      expected: 115,
      counted: 115,
      difference: 0,
    });
    expect(result.rows.at(-1)).toMatchObject({
      rowType: 'grand-total',
      expected: 115,
    });
  });

  it('reports operational flows separately from transfers for company totals', () => {
    const result = buildConsolidatedRows([
      {
        boxId: 'business-box',
        scopeType: 'business',
        name: 'Caja BUSINESS',
        reconciliation: null,
        methods: [{
          paymentMethod: 'cash',
          opening: 0,
          income: 140.5,
          expense: 0,
          operatingIn: 120.5,
          operatingOut: 0,
          internalTransferIn: 20,
          internalTransferOut: 0,
          internalTransferNet: 20,
          expected: 140.5,
        }],
      },
      {
        boxId: 'branch-box',
        scopeType: 'branch',
        branchName: 'Matriz',
        name: 'Caja Matriz',
        reconciliation: null,
        methods: [{
          paymentMethod: 'cash',
          opening: 0,
          income: 0,
          expense: 20,
          operatingIn: 0,
          operatingOut: 0,
          internalTransferIn: 0,
          internalTransferOut: 20,
          internalTransferNet: -20,
          expected: -20,
        }],
      },
    ], 'cash');

    expect(result.totals).toMatchObject({
      income: 140.5,
      expense: 20,
      operatingIn: 120.5,
      operatingOut: 0,
      internalTransferIn: 20,
      internalTransferOut: 20,
      internalTransferNet: 0,
      expected: 120.5,
    });
    expect(result.rows.at(-1)).toMatchObject({
      rowType: 'grand-total',
      operatingIn: 120.5,
      internalTransferNet: 0,
      expected: 120.5,
    });
  });

  it('filters reconciliation status without presenting partial counts as company totals', () => {
    const result = buildConsolidatedRows([
      {
        boxId: 'unreconciled-box',
        scopeType: 'branch',
        name: 'Caja',
        reconciliation: null,
        methods: [{
          paymentMethod: 'cash',
          opening: 0,
          income: 5,
          expense: 0,
          expected: 5,
          counted: null,
          difference: null,
        }],
      },
    ], 'cash', 'confirmed');

    expect(result.rows).toEqual([]);
    expect(result.totals.counted).toBeNull();
  });
});

describe('buildCountedByMethod', () => {
  it('keeps each amount under its canonical payment method', () => {
    expect(buildCountedByMethod({
      cash: '57.50',
      card: '0',
      transfer: '63',
      other: '',
    })).toEqual({
      cash: 57.5,
      card: 0,
      transfer: 63,
      other: 0,
    });
  });

  it('rejects negative and over-precision amounts', () => {
    expect(() => buildCountedByMethod({ cash: '-1' })).toThrow(/mayor o igual a cero/);
    expect(() => buildCountedByMethod({ transfer: '1.001' })).toThrow(/máximo dos decimales/);
  });
});

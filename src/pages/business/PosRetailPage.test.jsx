import fs from 'node:fs';
import path from 'node:path';

test('POS retail prioritizes the open cash session branch for scoped requests', () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'src/pages/business/PosRetailPage.jsx'),
    'utf8'
  );
  const precedence =
    /const branchId = activeCashSession\?\.branch_id \|\|\s*activeCashSession\?\.branchId \|\|\s*activeBranchId/;
  expect(source).toMatch(precedence);
  expect(source).toMatch(
    /X-Branch-Id.*effectiveBranchId/
  );
  expect(source).toMatch(
    /X-Emission-Point-Id.*effectiveEmissionPointId/
  );
});

test('POS retail prints the received cash separately from applied payment amounts', () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'src/pages/business/PosRetailPage.jsx'),
    'utf8'
  );
  expect(source).toMatch(/recibido:\s*esCash\s*\?\s*cashReceived\s*:\s*0/);
  expect(source).toMatch(/payment:\s*paymentBreakdown/);
  expect(source).toMatch(
    /ordenParaImprimir,\s*cashPaidAmt,\s*cambioFinal,[\s\S]*?paymentMethod,\s*payments,/
  );
  expect(source).not.toMatch(/recibido:\s*esCash\s*\?\s*paid\s*\+\s*Math\.max/);
});

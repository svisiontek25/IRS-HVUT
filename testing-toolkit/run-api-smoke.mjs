import assert from 'node:assert/strict';

const portArg = process.argv.find((a) => a.startsWith('--port='));
const PORT = portArg ? portArg.split('=')[1] : process.env.PORT || '3000';
const BASE_URL = `http://127.0.0.1:${PORT}`;

console.log(`==========================================================`);
console.log(` IRS-HVUT v1.1 - Live HTTP API Smoke & Integration Tests`);
console.log(` Target: ${BASE_URL}`);
console.log(`==========================================================`);

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  return res;
}

async function main() {
  // 1. Bootstrap health check
  const bootRes = await request('/api/bootstrap');
  assert.equal(bootRes.status, 200, 'GET /api/bootstrap should return 200');
  const boot = await bootRes.json();
  assert.ok(Array.isArray(boot.users), 'bootstrap.users must be an array');
  console.log('✔ GET /api/bootstrap (200 OK)');

  // 2. Register negative check (short password)
  const badRegRes = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      firstName: 'QA',
      lastName: 'Tester',
      email: `qa.${Date.now()}@example.com`,
      phone: '5551234567',
      password: '123',
    }),
  });
  assert.equal(badRegRes.status, 400, 'Short password must return 400');
  console.log('✔ POST /api/auth/register rejects short password (400)');

  // 3. Register valid user
  const email = `qa.smoke.${Date.now()}@example.com`;
  const regRes = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      firstName: 'QA',
      lastName: 'Engineer',
      email,
      phone: '5551234567',
      password: 'QaPassword123',
    }),
  });
  assert.equal(regRes.status, 200, 'Valid registration should return 200');
  const regData = await regRes.json();
  const userId = regData.user.id;
  assert.ok(userId, 'Registered user must have an id');
  console.log(`✔ POST /api/auth/register created user ${userId}`);

  // 4. Login negative & positive
  const badLogin = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'WrongPassword' }),
  });
  assert.equal(badLogin.status, 401, 'Wrong password must return 401');

  const goodLogin = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'QaPassword123' }),
  });
  assert.equal(goodLogin.status, 200, 'Valid login must return 200');
  console.log('✔ POST /api/auth/login (401 invalid / 200 valid)');

  // 5. Business creation (invalid EIN -> 400, valid -> 200)
  const badBiz = await request('/api/businesses', {
    method: 'POST',
    body: JSON.stringify({
      ownerUserId: userId,
      ein: '11-1111111',
      legalName: 'QA Carrier LLC',
      addressLine1: '100 Test Way',
      city: 'Dallas',
      state: 'TX',
      zip: '75001',
      signingAuthorityName: 'QA Engineer',
      signingAuthorityTitle: 'Owner',
      phone: '5551234567',
    }),
  });
  assert.equal(badBiz.status, 400, 'Repeating EIN digits must return 400');

  const goodBiz = await request('/api/businesses', {
    method: 'POST',
    body: JSON.stringify({
      ownerUserId: userId,
      ein: '23-4567890',
      legalName: 'QA Carrier LLC',
      addressLine1: '100 Test Way',
      city: 'Dallas',
      state: 'TX',
      zip: '75001',
      signingAuthorityName: 'QA Engineer',
      signingAuthorityTitle: 'Owner',
      phone: '5551234567',
    }),
  });
  assert.equal(goodBiz.status, 200, 'Valid business creation must return 200');
  const bizData = await goodBiz.json();
  const bizId = bizData.business.id;
  assert.equal(bizData.business.nameControl, 'QACA');
  console.log(`✔ POST /api/businesses created ${bizId} (NameControl: QACA)`);

  // 6. Ensure simulator is AUTO_ACCEPT
  const simRes = await request('/api/simulator', {
    method: 'PATCH',
    body: JSON.stringify({ mode: 'AUTO_ACCEPT', simulatedDelayMs: 0 }),
  });
  assert.equal(simRes.status, 200, 'PATCH /api/simulator must return 200');
  console.log('✔ PATCH /api/simulator (AUTO_ACCEPT)');

  // 7. Create Draft Filing
  const filingId = `FIL-QA-${Date.now()}`;
  const vin = '1FUJGLD50NL100000';
  const createFilingRes = await request('/api/filings', {
    method: 'POST',
    body: JSON.stringify({
      id: filingId,
      businessId: bizId,
      formType: '2290_ORIG',
      taxYear: '2026-2027',
      firstUsedMonth: 7,
      addressChange: false,
      finalReturn: false,
      status: 'DRAFT',
      totalTaxDue: 550,
      totalCredits: 0,
      netTaxDue: 550,
      createdAt: new Date().toISOString(),
      lines: [
        {
          id: `line-${Date.now()}`,
          filingId,
          vin,
          unitNumber: 'QA-01',
          weightCategory: 'V',
          isLogging: false,
          isAgricultural: false,
          lineType: 'TAXABLE',
          computedTax: 550,
        },
      ],
    }),
  });
  assert.equal(createFilingRes.status, 200, 'POST /api/filings must return 200');
  console.log(`✔ POST /api/filings created ${filingId}`);

  // 8. Checkout & Transmit
  const submitRes = await request(`/api/filings/${filingId}/checkout-submit`, {
    method: 'POST',
    body: JSON.stringify({
      actorRole: 'OWNER_OP',
      actorName: 'QA Engineer',
      cardNumber: '4242424242424242',
      pinSignature: '12345',
      promoCode: 'POCFREE',
      taxPayment: {
        id: `pay-${Date.now()}`,
        filingId,
        method: 'CHECK',
      },
    }),
  });
  assert.equal(submitRes.status, 200, 'checkout-submit must return 200');
  const submitData = await submitRes.json();
  assert.equal(submitData.filing.status, 'ACCEPTED', 'Filing must be ACCEPTED');
  console.log(`✔ POST /api/filings/${filingId}/checkout-submit -> ACCEPTED`);

  // 9. Verify all 3 PDF endpoints return valid PDFs
  for (const kind of ['form2290', 'schedule1', 'voucher']) {
    const pdfRes = await fetch(`${BASE_URL}/api/filings/${filingId}/${kind}`);
    assert.equal(pdfRes.status, 200, `GET /api/filings/${filingId}/${kind} must return 200`);
    assert.ok(
      pdfRes.headers.get('content-type')?.includes('application/pdf'),
      `${kind} must return application/pdf`,
    );
    const bytes = new Uint8Array(await pdfRes.arrayBuffer());
    assert.ok(bytes.length > 5000, `${kind} PDF must be > 5KB`);
    const headerStr = String.fromCharCode(...bytes.slice(0, 5));
    assert.equal(headerStr, '%PDF-', `${kind} must start with %PDF-`);
    console.log(`✔ GET /api/filings/${filingId}/${kind} (${bytes.length} bytes, valid %PDF-)`);
  }

  console.log('\nALL LIVE HTTP API SMOKE TESTS PASSED!');
}

main().catch((err) => {
  console.error('\n✖ HTTP API Smoke Test Failed:', err);
  process.exit(1);
});

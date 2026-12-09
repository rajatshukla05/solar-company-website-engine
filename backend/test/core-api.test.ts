import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { bearer, publicToken, readPublicToken } from '../src/auth.js';
import { csvCell } from '../src/crm.js';
import { checkStageChange, normalizePhone, stageInput } from '../src/leads.js';

test('signed public tokens enforce purpose scope and reject tampering or expiry', () => {
  const leadId = '507f1f77bcf86cd799439011';
  const snapshotId = '507f1f77bcf86cd799439012';
  const booking = publicToken(leadId, 'booking');
  const report = publicToken(leadId, 'report', snapshotId);

  assert.deepEqual(readPublicToken(booking, 'booking'), { leadId, snapshotId: undefined });
  assert.deepEqual(readPublicToken(report, 'report'), { leadId, snapshotId });

  // Wrong purpose must fail
  assert.throws(() => readPublicToken(booking, 'report'), { status: 401 });
  assert.throws(() => readPublicToken(report, 'booking'), { status: 401 });

  // Expired token must fail
  const expired = jwt.sign({}, process.env.REPORT_TOKEN_SECRET || 'dev-report-secret', {
    algorithm: 'HS256',
    issuer: 'solar-lead-engine',
    audience: 'booking',
    subject: leadId,
    expiresIn: -10,
  });
  assert.throws(() => readPublicToken(expired, 'booking'), { status: 401 });
});

test('phone normalization defaults to India and rejects invalid numbers', () => {
  assert.equal(normalizePhone('9876543210'), '+919876543210');
  assert.equal(normalizePhone('+91 98765 43210'), '+919876543210');
  assert.equal(normalizePhone('+1 415 555 2671'), '+14155552671');
  assert.throws(() => normalizePhone('12345'), { status: 400 });
});

test('CSV export neutralizes spreadsheet formula injection', () => {
  assert.equal(csvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
  assert.equal(csvCell('+cmd|calc'), '"\'+cmd|calc"');
  assert.equal(csvCell('@evil'), '"\'@evil"');
  assert.equal(csvCell('Ramesh "Solar"'), '"Ramesh ""Solar"""');
});

test('bearer token extraction rejects missing or malformed headers', () => {
  assert.equal(bearer('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.throws(() => bearer(undefined), { status: 401 });
  assert.throws(() => bearer('Basic xyz'), { status: 401 });
});

test('stageInput and checkStageChange enforce CRM state machine rules', () => {
  const validContacted = stageInput.safeParse({
    expectedStage: 'NEW',
    stage: 'CONTACTED',
    callNote: 'Called customer',
  });
  assert.equal(validContacted.success, true);

  const validWon = stageInput.safeParse({
    expectedStage: 'QUOTED',
    stage: 'WON',
    finalSystemKw: 4.32,
    wonValuePaise: 15960000,
  });
  assert.equal(validWon.success, true);

  const badKw = stageInput.safeParse({
    expectedStage: 'QUOTED',
    stage: 'WON',
    finalSystemKw: -2,
    wonValuePaise: 15960000,
  });
  assert.equal(badKw.success, false);

  // Valid transition
  assert.doesNotThrow(() => checkStageChange('NEW', { stage: 'CONTACTED', callNote: 'Spoke with owner' }, false, false));
  // Missing callNote
  assert.throws(() => checkStageChange('NEW', { stage: 'CONTACTED' }, false, false), { status: 400 });
  // Stale stage conflict
  assert.throws(() => checkStageChange('CONTACTED', { expectedStage: 'NEW', stage: 'CONTACTED', callNote: 'x' }, false, false), { status: 409 });
  // Terminal stage cannot reopen
  assert.throws(() => checkStageChange('WON', { stage: 'CONTACTED', callNote: 'Reopen' }, true, true), { status: 409 });
  assert.throws(() => checkStageChange('LOST', { stage: 'NEW' }, false, false), { status: 409 });
});

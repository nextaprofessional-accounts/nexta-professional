import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');

function loadRulesSource(): string {
  if (fs.existsSync(rulesPath)) return fs.readFileSync(rulesPath, 'utf8');
  return fs.readFileSync(draftPath, 'utf8');
}

test('Firestore rules enforce default-deny global safety net and rules_version 2', () => {
  const src = loadRulesSource();
  assert.match(src, /rules_version\s*=\s*'2';/);
  assert.match(src, /match \/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;\s*\}/);
});

test('Firestore rules enforce email_verified, strict ID regex, and temporal integrity', () => {
  const src = loadRulesSource();
  assert.match(src, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(src, /function isValidId\(id\)/);
  assert.match(src, /request\.time/);
});

test('Firestore rules cover all blueprint collections without blanket isSignedIn list reads', () => {
  const src = loadRulesSource();
  const collections = [
    'match /users/{userId}',
    'match /admins/{adminId}',
    'match /staff/{staffId}',
    'match /clients/{clientId}',
    'match /tasks/{taskId}',
    'match /dutyLogs/{logId}',
    'match /notifications/{notificationId}',
    'match /payrollSettings/{settingId}',
    'match /invoices/{invoiceId}',
    'match /expenses/{expenseId}',
    'match /journalEntries/{entryId}',
    'match /bankTransactions/{txId}',
  ];
  for (const col of collections) {
    assert.ok(src.includes(col), `Missing match block for ${col}`);
  }
  assert.doesNotMatch(src, /allow\s+(read|list)\s*:\s*if\s+isSignedIn\(\)\s*;/);
});

test('Firestore rules enforce terminal state locking on completed tasks, paid invoices, settled expenses, reversed journals, and reconciled bank rows', () => {
  const src = loadRulesSource();
  assert.match(src, /existing\(\)\.status\s*!=\s*'completed'/);
  assert.match(src, /existing\(\)\.status\s*!=\s*'paid'/);
  assert.match(src, /existing\(\)\.status\s*!=\s*'reversed'/);
  assert.match(src, /existing\(\)\.reconciled\s*==\s*false/);
  assert.match(src, /data\.debitAccountCode\s*!=\s*data\.creditAccountCode/);
  assert.match(src, /isValidAccountingTask\(incoming\(\)\)/);
  assert.match(src, /isValidClientInvoice\(incoming\(\)\)/);
  assert.match(src, /isValidFinanceExpense\(incoming\(\)\)/);
  assert.match(src, /isValidJournalEntry\(incoming\(\)\)/);
  assert.match(src, /isValidBankTransaction\(incoming\(\)\)/);
  assert.match(src, /affectedKeys\(\)\.hasOnly\(/);
});

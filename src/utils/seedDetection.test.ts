import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isLegacySeedDocId,
  findLegacySeedRecords,
  todayIsoDate,
  currentMonthKey,
  addDaysIsoDate,
  endOfMonthIsoDate,
} from './seedDetection.ts';

describe('isLegacySeedDocId', () => {
  it('matches exact legacy seed document IDs', () => {
    assert.equal(isLegacySeedDocId('client_meridian', 'clients'), true);
    assert.equal(isLegacySeedDocId('staff_priya', 'staff'), true);
    assert.equal(isLegacySeedDocId('task_101', 'tasks'), true);
    assert.equal(isLegacySeedDocId('log_218', 'dutyLogs'), true);
    assert.equal(isLegacySeedDocId('inv_305', 'invoices'), true);
    assert.equal(isLegacySeedDocId('exp_401', 'expenses'), true);
    assert.equal(isLegacySeedDocId('jv_503', 'journalEntries'), true);
    assert.equal(isLegacySeedDocId('tx_608', 'bankTransactions'), true);
    assert.equal(isLegacySeedDocId('notif_4', 'notifications'), true);
  });

  it('matches UID-suffixed legacy seed document IDs from previous cloud seeding', () => {
    assert.equal(isLegacySeedDocId('client_meridian_AbC12345', 'clients'), true);
    assert.equal(isLegacySeedDocId('staff_rohan_xYz99887', 'staff'), true);
    assert.equal(isLegacySeedDocId('task_104_a1b2c3d4', 'tasks'), true);
    assert.equal(isLegacySeedDocId('inv_301_9f8e7d6c', 'invoices'), true);
  });

  it('NEVER matches real user-created timestamp/custom IDs', () => {
    assert.equal(isLegacySeedDocId('client_1765249000123', 'clients'), false);
    assert.equal(isLegacySeedDocId('staff_1765249000123', 'staff'), false);
    assert.equal(isLegacySeedDocId('task_1765249000123', 'tasks'), false);
    assert.equal(isLegacySeedDocId('log_1765249000123', 'dutyLogs'), false);
    assert.equal(isLegacySeedDocId('inv_1765249000123', 'invoices'), false);
    assert.equal(isLegacySeedDocId('exp_1765249000123', 'expenses'), false);
    assert.equal(isLegacySeedDocId('jv_1765249000123', 'journalEntries'), false);
    assert.equal(isLegacySeedDocId('tx_1765249000123', 'bankTransactions'), false);
    assert.equal(isLegacySeedDocId('notif_1765249000123', 'notifications'), false);
    assert.equal(isLegacySeedDocId('client_meridian_holdings_2027', 'clients'), false);
    assert.equal(isLegacySeedDocId('task_1010', 'tasks'), false);
    assert.equal(isLegacySeedDocId('', 'clients'), false);
  });

  it('enforces collection-specific matching when collection is specified', () => {
    assert.equal(isLegacySeedDocId('client_meridian', 'staff'), false);
    assert.equal(isLegacySeedDocId('staff_priya', 'clients'), false);
  });
});

describe('findLegacySeedRecords', () => {
  it('separates legacy seed docs from real user docs accurately', () => {
    const scan = findLegacySeedRecords({
      clients: [
        { id: 'client_meridian_abc12345' },
        { id: 'client_1765249000123' },
      ],
      staff: [
        { id: 'staff_priya_abc12345' },
        { id: 'staff_1765249000999' },
      ],
      tasks: [{ id: 'task_101_abc12345' }, { id: 'task_1765250000111' }],
      dutyLogs: [{ id: 'log_1765250000222' }],
      invoices: [{ id: 'inv_301_abc12345' }],
      expenses: [],
      journalEntries: [],
      bankTransactions: [],
      notifications: [{ id: 'notif_1_abc12345' }],
      clientBudgets: [{ id: 'budget_client_1765249000123' }],
    });

    assert.equal(scan.totalCount, 5);
    assert.deepEqual(scan.idsByCollection.clients, ['client_meridian_abc12345']);
    assert.deepEqual(scan.idsByCollection.staff, ['staff_priya_abc12345']);
    assert.deepEqual(scan.idsByCollection.tasks, ['task_101_abc12345']);
    assert.deepEqual(scan.idsByCollection.dutyLogs, []);
    assert.deepEqual(scan.idsByCollection.invoices, ['inv_301_abc12345']);
    assert.deepEqual(scan.idsByCollection.notifications, ['notif_1_abc12345']);
    assert.deepEqual(scan.idsByCollection.clientBudgets, []);
  });
});

describe('date helpers', () => {
  it('formats local dates and month ends reliably', () => {
    const sample = new Date(2026, 11, 9); // Dec 9, 2026
    assert.equal(todayIsoDate(sample), '2026-12-09');
    assert.equal(currentMonthKey(sample), '2026-12');
    assert.equal(addDaysIsoDate('2026-12-09', 15), '2026-12-24');
    assert.equal(endOfMonthIsoDate('2026-12'), '2026-12-31');
    assert.equal(endOfMonthIsoDate('2026-02'), '2026-02-28');
  });
});

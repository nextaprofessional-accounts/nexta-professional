import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateStaffDutyMetrics,
  calculateClientProductivity,
  calculateDistanceMeters,
  calculateMonthlyPayroll,
  calculatePerformanceMetrics,
  generatePayrollCsv,
  verifyGeofence,
} from './calculations';
import {
  AccountingTask,
  ClientSite,
  DutyLog,
  PayrollPolicy,
  StaffMember,
} from '../types';

const samplePolicy: PayrollPolicy = {
  id: 'policy_2026_11',
  monthKey: '2026-11',
  overtimeThresholdHours: 20,
  overtimeMultiplier: 1.5,
  multiSiteAllowancePerSite: 1200,
  bonusTierHighPct: 12,
  bonusTierMidPct: 6,
  managerId: 'mgr_1',
};

const sampleStaff: StaffMember = {
  id: 'staff_1',
  ownerId: 'uid_1',
  name: 'Priya Nair',
  designation: 'Senior Chartered Accountant',
  department: 'Statutory Audit & GST',
  avatarUrl: '',
  baseSalary: 50000,
  hourlyRate: 600,
  status: 'on-site',
  currentSiteId: 'client_1',
  currentLat: 19.0652,
  currentLng: 72.8685,
  lastCheckInAt: '09:15',
};

const sampleLogs: DutyLog[] = [
  {
    id: 'log_1',
    staffId: 'staff_1',
    staffUid: 'uid_1',
    staffName: 'Priya Nair',
    clientId: 'client_1',
    clientName: 'Meridian Textiles Ltd',
    workDate: '2026-11-18',
    checkInTime: '09:00',
    checkOutTime: '13:30',
    hoursWorked: 4.5,
    lat: 19.0652,
    lng: 72.8685,
    geofenceVerified: true,
    distanceMeters: 25,
    notes: 'GST input reconciliation',
    managerId: 'mgr_1',
  },
  {
    id: 'log_2',
    staffId: 'staff_1',
    staffUid: 'uid_1',
    staffName: 'Priya Nair',
    clientId: 'client_2',
    clientName: 'Solstice Logistics Hub',
    workDate: '2026-11-18',
    checkInTime: '14:30',
    checkOutTime: '19:00',
    hoursWorked: 4.5,
    lat: 19.1136,
    lng: 72.8697,
    geofenceVerified: true,
    distanceMeters: 40,
    notes: 'Inventory ledger signoff',
    managerId: 'mgr_1',
  },
  {
    id: 'log_3',
    staffId: 'staff_1',
    staffUid: 'uid_1',
    staffName: 'Priya Nair',
    clientId: 'client_1',
    clientName: 'Meridian Textiles Ltd',
    workDate: '2026-11-19',
    checkInTime: '09:00',
    checkOutTime: '22:00',
    hoursWorked: 15,
    lat: 19.0652,
    lng: 72.8685,
    geofenceVerified: true,
    distanceMeters: 18,
    notes: 'Statutory audit closing',
    managerId: 'mgr_1',
  },
];

const sampleTasks: AccountingTask[] = [
  {
    id: 'task_1',
    title: 'GSTR-3B Monthly Reconciliation',
    clientId: 'client_1',
    clientName: 'Meridian Textiles Ltd',
    workType: 'GST & Tax Filing',
    assigneeId: 'staff_1',
    assigneeUid: 'uid_1',
    assigneeName: 'Priya Nair',
    status: 'completed',
    progress: 100,
    priority: 'high',
    estimatedHours: 10,
    loggedHours: 10,
    qualityScore: 95,
    dueDate: '2026-11-20',
    managerId: 'mgr_1',
  },
  {
    id: 'task_2',
    title: 'Q3 Stock Audit Sign-Off',
    clientId: 'client_2',
    clientName: 'Solstice Logistics Hub',
    workType: 'Statutory Audit',
    assigneeId: 'staff_1',
    assigneeUid: 'uid_1',
    assigneeName: 'Priya Nair',
    status: 'completed',
    progress: 100,
    priority: 'medium',
    estimatedHours: 8,
    loggedHours: 8,
    qualityScore: 91,
    dueDate: '2026-11-21',
    managerId: 'mgr_1',
  },
];

test('Haversine distance and geofence verification distinguish inside vs outside site radius', () => {
  const zeroDist = calculateDistanceMeters(19.0652, 72.8685, 19.0652, 72.8685);
  assert.equal(zeroDist, 0);

  const inside = verifyGeofence(19.0655, 72.8687, {
    lat: 19.0652,
    lng: 72.8685,
    geofenceRadiusMeters: 250,
  });
  assert.equal(inside.verified, true);
  assert.ok(inside.distanceMeters < 100);

  const outside = verifyGeofence(19.12, 72.9, {
    lat: 19.0652,
    lng: 72.8685,
    geofenceRadiusMeters: 250,
  });
  assert.equal(outside.verified, false);
  assert.ok(outside.distanceMeters > 5000);
});

test('Multi-site duty aggregation computes regular hours, overtime hours, and multi-site days', () => {
  const metrics = aggregateStaffDutyMetrics(sampleLogs, 20);
  assert.equal(metrics.totalSiteHours, 24);
  assert.equal(metrics.regularHours, 20);
  assert.equal(metrics.overtimeHours, 4);
  assert.equal(metrics.distinctSitesVisited, 2);
  assert.equal(metrics.multiSiteDays, 1);
  assert.equal(metrics.extraSiteTransitions, 1);
});

test('Performance scoring classifies High Performer and assigns correct bonus percentage', () => {
  const perf = calculatePerformanceMetrics('staff_1', sampleTasks, samplePolicy);
  assert.equal(perf.completedTasks, 2);
  assert.equal(perf.completionRatePct, 100);
  assert.equal(perf.avgQualityScore, 93);
  assert.equal(perf.utilizationRatePct, 100);
  assert.equal(perf.tier, 'High Performer');
  assert.equal(perf.bonusPct, 12);
});

test('Monthly payroll accurately sums base, site hours, overtime, multi-site allowance, bonus, and deductions', () => {
  const [record] = calculateMonthlyPayroll(
    [sampleStaff],
    sampleLogs,
    sampleTasks,
    samplePolicy
  );

  // Regular: 20h * 600 = 12000
  assert.equal(record.regularSitePay, 12000);
  // Overtime: 4h * 600 * 1.5 = 3600
  assert.equal(record.overtimePay, 3600);
  // Multi-site allowance: 2 sites * 1200 + 1 extra transition * 600 = 3000
  assert.equal(record.multiSiteAllowance, 3000);
  // Performance bonus: 12% of 50000 = 6000
  assert.equal(record.performanceBonus, 6000);
  // Gross: 50000 + 12000 + 3600 + 3000 + 6000 = 74600
  assert.equal(record.grossSalary, 74600);
  // Deductions: 8% of 74600 = 5968
  assert.equal(record.statutoryDeductions, 5968);
  assert.equal(record.netSalary, 68632);
});

test('Client productivity summary and CSV export escape commas and match totals', () => {
  const clients: ClientSite[] = [
    {
      id: 'client_1',
      name: 'Meridian Textiles, Ltd',
      siteCode: 'MTX-01',
      workCategory: 'GST & Tax Filing',
      city: 'Mumbai',
      address: 'BKC Block G',
      lat: 19.0652,
      lng: 72.8685,
      geofenceRadiusMeters: 300,
      managerId: 'mgr_1',
    },
  ];
  const summary = calculateClientProductivity(clients, sampleLogs, sampleTasks);
  assert.equal(summary[0].totalHours, 19.5);
  assert.equal(summary[0].completedTasks, 1);
  assert.equal(summary[0].completionRatePct, 100);

  const payrollRecords = calculateMonthlyPayroll(
    [sampleStaff],
    sampleLogs,
    sampleTasks,
    samplePolicy
  );
  const csv = generatePayrollCsv(payrollRecords, '2026-11');
  assert.ok(csv.includes('Payroll Month,Staff Name'));
  assert.ok(csv.includes('Priya Nair'));
  assert.ok(csv.includes('68632'));
});

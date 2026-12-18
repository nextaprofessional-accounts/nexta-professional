import {
  AccountingTask,
  ClientProductivitySummary,
  ClientSite,
  DutyLog,
  PayrollPolicy,
  PerformanceMetrics,
  StaffMember,
  StaffPayrollRecord,
} from '../types';

const EARTH_RADIUS_METERS = 6371000;

/**
 * Computes the great-circle distance between two GPS coordinates in meters using the Haversine formula.
 */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

/**
 * Verifies whether a staff GPS ping falls within a client site's geofence radius.
 */
export function verifyGeofence(
  staffLat: number,
  staffLng: number,
  site: Pick<ClientSite, 'lat' | 'lng' | 'geofenceRadiusMeters'>
): { verified: boolean; distanceMeters: number } {
  const distanceMeters = calculateDistanceMeters(
    staffLat,
    staffLng,
    site.lat,
    site.lng
  );
  return {
    verified: distanceMeters <= site.geofenceRadiusMeters,
    distanceMeters,
  };
}

/**
 * Aggregates site duty hours, overtime hours, distinct client sites, and multi-site days for a staff member.
 */
export function aggregateStaffDutyMetrics(
  logs: DutyLog[],
  overtimeThresholdHours: number
): {
  totalSiteHours: number;
  regularHours: number;
  overtimeHours: number;
  distinctSitesVisited: number;
  multiSiteDays: number;
  extraSiteTransitions: number;
} {
  const totalSiteHours = Number(
    logs.reduce((sum, log) => sum + Math.max(0, log.hoursWorked), 0).toFixed(2)
  );
  const regularHours = Number(
    Math.min(totalSiteHours, Math.max(0, overtimeThresholdHours)).toFixed(2)
  );
  const overtimeHours = Number(
    Math.max(0, totalSiteHours - Math.max(0, overtimeThresholdHours)).toFixed(2)
  );

  const distinctSiteSet = new Set<string>();
  const sitesPerDate: Record<string, Set<string>> = {};

  for (const log of logs) {
    distinctSiteSet.add(log.clientId);
    if (!sitesPerDate[log.workDate]) {
      sitesPerDate[log.workDate] = new Set<string>();
    }
    sitesPerDate[log.workDate].add(log.clientId);
  }

  let multiSiteDays = 0;
  let extraSiteTransitions = 0;
  for (const siteSet of Object.values(sitesPerDate)) {
    if (siteSet.size > 1) {
      multiSiteDays += 1;
      extraSiteTransitions += siteSet.size - 1;
    }
  }

  return {
    totalSiteHours,
    regularHours,
    overtimeHours,
    distinctSitesVisited: distinctSiteSet.size,
    multiSiteDays,
    extraSiteTransitions,
  };
}

/**
 * Computes weighted performance index (completion rate 45%, quality score 35%, hours efficiency 20%).
 */
export function calculatePerformanceMetrics(
  staffId: string,
  tasks: AccountingTask[],
  policy: Pick<PayrollPolicy, 'bonusTierHighPct' | 'bonusTierMidPct'>
): PerformanceMetrics {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'completed').length;

  const completionRatePct =
    totalTasks > 0
      ? Math.round(
          (tasks.reduce(
            (sum, t) => sum + (t.status === 'completed' ? 100 : t.progress),
            0
          ) /
            (totalTasks * 100)) *
            100
        )
      : 0;

  const avgQualityScore =
    totalTasks > 0
      ? Math.round(
          tasks.reduce((sum, t) => sum + t.qualityScore, 0) / totalTasks
        )
      : 0;

  const totalEstimated = tasks.reduce((sum, t) => sum + t.estimatedHours, 0);
  const totalLogged = tasks.reduce((sum, t) => sum + t.loggedHours, 0);
  const utilizationRatePct =
    totalEstimated > 0
      ? Math.min(100, Math.round((totalLogged / totalEstimated) * 100))
      : 0;

  const performanceIndex =
    totalTasks > 0
      ? Math.round(
          completionRatePct * 0.45 +
            avgQualityScore * 0.35 +
            utilizationRatePct * 0.2
        )
      : 0;

  let tier: PerformanceMetrics['tier'] = 'Developing';
  let bonusPct = 0;
  if (performanceIndex >= 85) {
    tier = 'High Performer';
    bonusPct = policy.bonusTierHighPct;
  } else if (performanceIndex >= 70) {
    tier = 'Meets Target';
    bonusPct = policy.bonusTierMidPct;
  }

  return {
    staffId,
    totalTasks,
    completedTasks,
    completionRatePct,
    avgQualityScore,
    utilizationRatePct,
    performanceIndex,
    tier,
    bonusPct,
  };
}

/**
 * Computes full monthly payroll records for every staff member based on site hours, multi-site visits, and performance metrics.
 */
export function calculateMonthlyPayroll(
  staffList: StaffMember[],
  dutyLogs: DutyLog[],
  tasks: AccountingTask[],
  policy: PayrollPolicy
): StaffPayrollRecord[] {
  return staffList.map((staff) => {
    const staffLogs = dutyLogs.filter((l) => l.staffId === staff.id);
    const staffTasks = tasks.filter((t) => t.assigneeId === staff.id);
    const duty = aggregateStaffDutyMetrics(
      staffLogs,
      policy.overtimeThresholdHours
    );
    const performance = calculatePerformanceMetrics(staff.id, staffTasks, policy);

    const regularSitePay = Math.round(duty.regularHours * staff.hourlyRate);
    const overtimePay = Math.round(
      duty.overtimeHours * staff.hourlyRate * policy.overtimeMultiplier
    );
    const multiSiteAllowance = Math.round(
      duty.distinctSitesVisited * policy.multiSiteAllowancePerSite +
        duty.extraSiteTransitions * Math.round(policy.multiSiteAllowancePerSite * 0.5)
    );
    const performanceBonus = Math.round(
      staff.baseSalary * (performance.bonusPct / 100)
    );
    const grossSalary =
      staff.baseSalary +
      regularSitePay +
      overtimePay +
      multiSiteAllowance +
      performanceBonus;
    // Standard 8% statutory PF + professional tax deduction
    const statutoryDeductions = Math.round(grossSalary * 0.08);
    const netSalary = Math.max(0, grossSalary - statutoryDeductions);

    return {
      staff,
      totalSiteHours: duty.totalSiteHours,
      regularHours: duty.regularHours,
      overtimeHours: duty.overtimeHours,
      distinctSitesVisited: duty.distinctSitesVisited,
      multiSiteDays: duty.multiSiteDays,
      siteShiftsCount: staffLogs.length,
      baseSalary: staff.baseSalary,
      regularSitePay,
      overtimePay,
      multiSiteAllowance,
      performanceBonus,
      grossSalary,
      statutoryDeductions,
      netSalary,
      performance,
      shiftLogs: staffLogs,
      completedTasksList: staffTasks.filter((t) => t.status === 'completed'),
    };
  });
}

/**
 * Computes per-client billable hours, visit counts, and task completion analytics.
 */
export function calculateClientProductivity(
  clients: ClientSite[],
  dutyLogs: DutyLog[],
  tasks: AccountingTask[]
): ClientProductivitySummary[] {
  return clients.map((client) => {
    const clientLogs = dutyLogs.filter((l) => l.clientId === client.id);
    const clientTasks = tasks.filter((t) => t.clientId === client.id);
    const completedTasks = clientTasks.filter(
      (t) => t.status === 'completed'
    ).length;
    const totalHours = Number(
      clientLogs.reduce((sum, l) => sum + l.hoursWorked, 0).toFixed(1)
    );
    const staffSet = new Set<string>([
      ...clientLogs.map((l) => l.staffId),
      ...clientTasks.map((t) => t.assigneeId),
    ]);

    return {
      clientId: client.id,
      clientName: client.name,
      siteCode: client.siteCode,
      totalHours,
      visitCount: clientLogs.length,
      totalTasks: clientTasks.length,
      completedTasks,
      completionRatePct:
        clientTasks.length > 0
          ? Math.round((completedTasks / clientTasks.length) * 100)
          : 0,
      assignedStaffCount: staffSet.size,
    };
  });
}

/**
 * Escapes CSV values safely against commas, quotes, and newlines.
 */
export function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds an auditable Payroll Register CSV export.
 */
export function generatePayrollCsv(
  records: StaffPayrollRecord[],
  monthKey: string
): string {
  const headers = [
    'Payroll Month',
    'Staff Name',
    'Designation',
    'Total Site Hours',
    'Regular Hours',
    'Overtime Hours',
    'Distinct Client Sites',
    'Performance Index',
    'Performance Tier',
    'Base Retainer (INR)',
    'Site Hours Pay (INR)',
    'Overtime Pay (INR)',
    'Multi-Site Allowance (INR)',
    'Performance Bonus (INR)',
    'Statutory Deductions (INR)',
    'Net Salary Payable (INR)',
  ];

  const rows = records.map((r) => [
    monthKey,
    r.staff.name,
    r.staff.designation,
    r.totalSiteHours,
    r.regularHours,
    r.overtimeHours,
    r.distinctSitesVisited,
    r.performance.performanceIndex,
    r.performance.tier,
    r.baseSalary,
    r.regularSitePay,
    r.overtimePay,
    r.multiSiteAllowance,
    r.performanceBonus,
    r.statutoryDeductions,
    r.netSalary,
  ]);

  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n');
}

export function formatCurrencyINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

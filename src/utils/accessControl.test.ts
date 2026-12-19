import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_EMAIL,
  canAccessNav,
  countEnabledModules,
  emailToAccessId,
  formatLoginIdentifier,
  generateStrongPassword,
  getDefaultModulesForRole,
  getFirstAllowedNav,
  isSyntheticLoginEmail,
  isValidEmailFormat,
  isValidUsername,
  mapAuthErrorMessage,
  normalizeEmail,
  resolveEffectiveAccess,
  resolveLoginEmail,
  sanitizeUserAccessRecord,
  validatePassword,
} from './accessControl';

describe('accessControl helpers', () => {
  it('normalizes emails and produces Firestore-safe access IDs', () => {
    assert.equal(normalizeEmail('  Priya.Sharma@Firm.COM '), 'priya.sharma@firm.com');
    const id = emailToAccessId('Priya.Sharma+ops@firm.co.in');
    assert.match(id, /^[a-zA-Z0-9_-]{1,128}$/);
    assert.equal(id.startsWith('acc_'), true);
    assert.equal(isValidEmailFormat('priya@firm.com'), true);
    assert.equal(isValidEmailFormat('not-an-email'), false);
  });

  it('applies least-privilege role presets cleanly', () => {
    const adminMods = getDefaultModulesForRole('admin');
    const managerMods = getDefaultModulesForRole('manager');
    const staffMods = getDefaultModulesForRole('staff');

    assert.equal(countEnabledModules(adminMods), 8);
    assert.equal(managerMods.finance, true);
    assert.equal(managerMods.compliance, false);
    assert.equal(managerMods.setup, false);

    assert.equal(staffMods.overview, true);
    assert.equal(staffMods.tasks, true);
    assert.equal(staffMods.gps, true);
    assert.equal(staffMods.payroll, false);
    assert.equal(staffMods.finance, false);
    assert.equal(staffMods.compliance, false);
    assert.equal(staffMods.reports, false);
    assert.equal(staffMods.setup, false);
  });

  it('grants full access to bootstrapped admin and guest preview', () => {
    const guest = resolveEffectiveAccess({
      isAuthenticated: false,
      userEmail: null,
      userAccessRecord: null,
    });
    assert.equal(guest.isGuestPreview, true);
    assert.equal(guest.isAdmin, true);
    assert.equal(canAccessNav('access', guest), true);
    assert.equal(canAccessNav('compliance', guest), true);

    const admin = resolveEffectiveAccess({
      isAuthenticated: true,
      userEmail: ADMIN_EMAIL,
      emailVerified: true,
      userAccessRecord: null,
    });
    assert.equal(admin.isAdmin, true);
    assert.equal(admin.active, true);
    assert.equal(canAccessNav('access', admin), true);
  });

  it('does NOT grant admin access to unverified admin email', () => {
    const unverified = resolveEffectiveAccess({
      isAuthenticated: true,
      userEmail: ADMIN_EMAIL,
      emailVerified: false,
      userAccessRecord: null,
    });
    assert.equal(unverified.isAdmin, false);
    assert.equal(unverified.isPendingApproval, true);
    assert.equal(unverified.active, false);
    assert.equal(canAccessNav('overview', unverified), false);
  });

  it('marks unknown signed-in user as pending approval with zero modules', () => {
    const pending = resolveEffectiveAccess({
      isAuthenticated: true,
      userEmail: 'newstaff@firm.com',
      emailVerified: true,
      userAccessRecord: null,
      accessLoaded: true,
    });
    assert.equal(pending.isPendingApproval, true);
    assert.equal(pending.active, false);
    assert.equal(countEnabledModules(pending.modules), 0);
    assert.equal(canAccessNav('tasks', pending), false);
  });

  it('suspends deactivated user access immediately', () => {
    const record = sanitizeUserAccessRecord({
      email: 'rahul@firm.com',
      displayName: 'Rahul',
      role: 'manager',
      active: false,
    });
    const access = resolveEffectiveAccess({
      isAuthenticated: true,
      userEmail: 'rahul@firm.com',
      emailVerified: true,
      userAccessRecord: record,
      accessLoaded: true,
    });
    assert.equal(access.isSuspended, true);
    assert.equal(access.active, false);
    assert.equal(canAccessNav('overview', access), false);
    assert.equal(canAccessNav('finance', access), false);
  });

  it('enforces custom per-module toggles and picks first allowed fallback nav', () => {
    const record = sanitizeUserAccessRecord({
      email: 'anita@firm.com',
      displayName: 'Anita',
      role: 'staff',
      active: true,
      modules: {
        overview: false,
        tasks: true,
        gps: false,
        payroll: false,
        finance: true,
        compliance: false,
        reports: false,
        setup: false,
      },
    });
    const access = resolveEffectiveAccess({
      isAuthenticated: true,
      userEmail: 'anita@firm.com',
      emailVerified: true,
      userAccessRecord: record,
      accessLoaded: true,
    });
    assert.equal(access.active, true);
    assert.equal(access.isAdmin, false);
    assert.equal(canAccessNav('overview', access), false);
    assert.equal(canAccessNav('tasks', access), true);
    assert.equal(canAccessNav('finance', access), true);
    assert.equal(canAccessNav('compliance', access), false);
    assert.equal(canAccessNav('access', access), false);
    assert.equal(getFirstAllowedNav(access), 'tasks');
  });

  it('forces admin role records to have all modules enabled', () => {
    const adminRec = sanitizeUserAccessRecord({
      email: 'partner@firm.com',
      role: 'admin',
      active: true,
      modules: {
        overview: false,
        tasks: false,
        gps: false,
        payroll: false,
        finance: false,
        compliance: false,
        reports: false,
        setup: false,
      },
    });
    assert.equal(countEnabledModules(adminRec.modules), 8);
  });

  it('resolves short usernames and real emails cleanly', () => {
    assert.equal(isValidUsername('priya'), true);
    assert.equal(isValidUsername('priya.sharma_01'), true);
    assert.equal(isValidUsername('ab'), false);
    assert.equal(isValidUsername('bad user'), false);
    assert.equal(isValidUsername('a..b'), false);
    assert.equal(isValidUsername('priya@firm.com'), false);

    assert.equal(resolveLoginEmail('Priya'), 'priya@nexta.login');
    assert.equal(resolveLoginEmail('  priya@Firm.COM '), 'priya@firm.com');
    assert.equal(resolveLoginEmail('x'), null);
    assert.equal(resolveLoginEmail('bad@'), null);

    assert.equal(isSyntheticLoginEmail('priya@nexta.login'), true);
    assert.equal(isSyntheticLoginEmail('priya@firm.com'), false);
    assert.equal(formatLoginIdentifier('priya@nexta.login'), 'priya');
    assert.equal(formatLoginIdentifier('priya@firm.com'), 'priya@firm.com');
  });

  it('validates and generates strong passwords', () => {
    assert.equal(validatePassword('short'), 'Password must be at least 8 characters long.');
    assert.equal(validatePassword(''), 'Password must be at least 8 characters long.');
    assert.equal(validatePassword('a'.repeat(129)), 'Password must be 128 characters or fewer.');
    assert.equal(validatePassword('StrongPass!9'), null);

    const pw = generateStrongPassword(14);
    assert.equal(pw.length, 14);
    assert.equal(validatePassword(pw), null);
    assert.match(pw, /[A-Z]/);
    assert.match(pw, /[a-z]/);
    assert.match(pw, /[0-9]/);
    assert.match(pw, /[!@#$%^&*]/);
  });

  it('maps Firebase auth error codes to clear plain-language messages', () => {
    assert.match(
      mapAuthErrorMessage({ code: 'auth/invalid-credential' }),
      /Incorrect username\/email or password/
    );
    assert.match(
      mapAuthErrorMessage({ code: 'auth/operation-not-allowed' }),
      /Email\/Password/
    );
    assert.match(
      mapAuthErrorMessage({ code: 'auth/email-already-in-use' }),
      /already exists/
    );
    assert.match(
      mapAuthErrorMessage({ code: 'auth/weak-password' }),
      /at least 8 characters/
    );
  });
});

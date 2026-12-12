import assert from 'node:assert/strict';
import { once } from 'node:events';
import test, { after, before, beforeEach } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-only-for-isolated-auth-tests-123456789';
process.env.CLIENT_ORIGIN = 'http://127.0.0.1:5173';
process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS = '1500';

const [
  { createApp },
  { startReplicaSetDatabase },
  { authRateLimiters },
  { getTestOutbox },
  { hasPermission, rolePermissions },
] = await Promise.all([
  import('../app.js'),
  import('./testHarness.js'),
  import('../routes/auth.routes.js'),
  import('../services/emailService.js'),
  import('../config/permissions.js'),
]);

const cookieName = 'buildtrack_refresh';
const password = 'BuildTrack-Test-Password-1!';
let database;
let server;
let apiBase;

async function api(path, {
  method = 'GET',
  body,
  accessToken,
  refreshCookie,
  origin = process.env.CLIENT_ORIGIN,
} = {}) {
  const headers = { origin };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (accessToken) headers.authorization = `Bearer ${accessToken}`;
  if (refreshCookie) headers.cookie = refreshCookie;
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    body: await response.json(),
    setCookie: response.headers.get('set-cookie'),
  };
}

function cookiePair(setCookie) {
  assert.ok(setCookie, 'Expected response to set the refresh cookie');
  return setCookie.split(';', 1)[0];
}

function refreshToken(cookie) {
  const [name, value] = cookie.split('=', 2);
  assert.equal(name, cookieName);
  return decodeURIComponent(value);
}

async function register(suffix = 'auth') {
  const email = `auth-${suffix}-${Date.now()}@example.test`;
  const result = await api('/auth/register', {
    method: 'POST',
    body: {
      companyName: `Auth Test ${suffix}`,
      fullName: `Auth Admin ${suffix}`,
      email,
      phone: '+1-555-0110',
      address: '110 Authentication Test Road',
      password,
    },
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return {
    email,
    accessToken: result.body.data.accessToken,
    refreshCookie: cookiePair(result.setCookie),
    user: result.body.data.user,
  };
}

before(async () => {
  database = await startReplicaSetDatabase();
  server = createApp().listen(0);
  await once(server, 'listening');
  apiBase = `http://127.0.0.1:${server.address().port}/api/v1`;
});

beforeEach(async () => {
  await Promise.all(database.allModels.map((model) => model.deleteMany({})));
  getTestOutbox().length = 0;
  for (const limiter of Object.values(authRateLimiters)) {
    limiter.resetKey('::ffff:127.0.0.1');
    limiter.resetKey('127.0.0.1');
  }
});

after(async () => {
  if (server?.listening) {
    server.close();
    await once(server, 'close');
  }
  await database.close();
});

test('registration and login keep credentials and refresh secrets out of JSON responses', async () => {
  const account = await register();
  assert.equal(account.user.role, 'COMPANY_ADMIN');
  assert.equal(account.user.companyId.length, 24);
  assert.ok(account.accessToken);
  assert.match(account.refreshCookie, new RegExp(`^${cookieName}=`));
  assert.match(account.refreshCookie, /=/);
  const registrationCookie = await api('/auth/login', {
    method: 'POST',
    body: { email: account.email, password },
  });
  assert.match(registrationCookie.setCookie, /HttpOnly/i);
  assert.match(registrationCookie.setCookie, /SameSite=Strict/i);
  assert.match(registrationCookie.setCookie, /Path=\/api\/v1\/auth/i);

  const user = await database.models.users
    .findById(account.user.id)
    .select('+passwordHash +tokenVersion')
    .lean();
  assert.notEqual(user.passwordHash, password);
  assert.equal(user.tokenVersion, 0);

  const session = await database.allModels
    .find((model) => model.modelName === 'RefreshSession')
    .findOne({ userId: user._id })
    .select('+tokenHash')
    .lean();
  assert.notEqual(session.tokenHash, refreshToken(account.refreshCookie));

  const me = await api('/auth/me', { accessToken: account.accessToken });
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.email, account.email);
  assert.equal(Object.hasOwn(me.body.data.user, 'passwordHash'), false);

  const rejected = await api('/auth/login', {
    method: 'POST',
    body: { email: account.email, password: 'Wrong-Password-1!' },
  });
  assert.equal(rejected.status, 401);
  assert.equal(rejected.body.message, 'Email or password is incorrect');

  const loggedIn = registrationCookie;
  assert.equal(loggedIn.status, 200);
  assert.ok(loggedIn.body.data.accessToken);
  assert.equal(Object.hasOwn(loggedIn.body.data, 'refreshToken'), false);
  assert.notEqual(cookiePair(loggedIn.setCookie), account.refreshCookie);
});

test('refresh rotates one-time tokens and reuse revokes the complete session family', async () => {
  const account = await register('rotation');
  const firstToken = refreshToken(account.refreshCookie);
  const firstSession = await database.allModels
    .find((model) => model.modelName === 'RefreshSession')
    .findOne({ tokenHash: (await import('../services/authCrypto.js')).hashOpaqueToken(firstToken) })
    .select('+tokenHash');

  const rotated = await api('/auth/refresh', {
    method: 'POST',
    refreshCookie: account.refreshCookie,
  });
  assert.equal(rotated.status, 200);
  const secondCookie = cookiePair(rotated.setCookie);
  assert.notEqual(secondCookie, account.refreshCookie);
  const updatedFirstSession = await database.allModels
    .find((model) => model.modelName === 'RefreshSession')
    .findById(firstSession._id);
  assert.ok(updatedFirstSession.revokedAt);
  assert.ok(updatedFirstSession.replacedBySessionId);

  const replay = await api('/auth/refresh', {
    method: 'POST',
    refreshCookie: account.refreshCookie,
  });
  assert.equal(replay.status, 401);
  const family = await database.allModels
    .find((model) => model.modelName === 'RefreshSession')
    .find({ familyId: firstSession.familyId });
  assert.ok(family.length >= 2);
  assert.ok(family.every((session) => session.revokedAt));

  const newestReplay = await api('/auth/refresh', {
    method: 'POST',
    refreshCookie: secondCookie,
  });
  assert.equal(newestReplay.status, 401);
});

test('logout and logout-all invalidate refresh sessions and access tokens', async () => {
  const account = await register('logout');
  const loggedOut = await api('/auth/logout', {
    method: 'POST',
    refreshCookie: account.refreshCookie,
  });
  assert.equal(loggedOut.status, 200);
  assert.match(loggedOut.setCookie, /Expires=Thu, 01 Jan 1970/i);
  const afterLogout = await api('/auth/refresh', {
    method: 'POST',
    refreshCookie: account.refreshCookie,
  });
  assert.equal(afterLogout.status, 401);

  const second = await register('logout-all');
  const allLogout = await api('/auth/logout-all', {
    method: 'POST',
    accessToken: second.accessToken,
    refreshCookie: second.refreshCookie,
  });
  assert.equal(allLogout.status, 200);
  const invalidatedAccess = await api('/auth/me', { accessToken: second.accessToken });
  assert.equal(invalidatedAccess.status, 401);
  const invalidatedRefresh = await api('/auth/refresh', {
    method: 'POST',
    refreshCookie: second.refreshCookie,
  });
  assert.equal(invalidatedRefresh.status, 401);
});

test('forgot and reset password use uniform responses and one-time reset credentials', async () => {
  const account = await register('reset');
  const unknown = await api('/auth/forgot-password', {
    method: 'POST',
    body: { email: 'unknown-account@example.test' },
  });
  assert.equal(unknown.status, 200);

  const forgot = await api('/auth/forgot-password', {
    method: 'POST',
    body: { email: account.email },
  });
  assert.equal(forgot.status, 200);
  assert.equal(forgot.body.message, unknown.body.message);
  assert.equal(getTestOutbox().length, 1);
  const resetUrl = new URL(getTestOutbox()[0].text.match(/https?:\/\/\S+/)[0]);
  const token = resetUrl.searchParams.get('token');
  assert.ok(token);
  const resetModel = database.allModels.find((model) => model.modelName === 'PasswordResetToken');
  const resetRecord = await resetModel.findOne({ userId: account.user.id }).select('+tokenHash');
  assert.notEqual(resetRecord.tokenHash, token);

  const nextPassword = 'BuildTrack-New-Password-2!';
  const reset = await api('/auth/reset-password', {
    method: 'POST',
    body: { token, newPassword: nextPassword },
  });
  assert.equal(reset.status, 200);
  const reused = await api('/auth/reset-password', {
    method: 'POST',
    body: { token, newPassword: nextPassword },
  });
  assert.equal(reused.status, 400);

  const oldLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: account.email, password },
  });
  assert.equal(oldLogin.status, 401);
  const newLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: account.email, password: nextPassword },
  });
  assert.equal(newLogin.status, 200);
  const oldRefresh = await api('/auth/refresh', {
    method: 'POST',
    refreshCookie: account.refreshCookie,
  });
  assert.equal(oldRefresh.status, 401);

});

test('expired reset links are rejected', async () => {
  const account = await register('expired-reset');
  await api('/auth/forgot-password', {
    method: 'POST',
    body: { email: account.email },
  });
  const token = new URL(getTestOutbox().at(-1).text.match(/https?:\/\/\S+/)[0])
    .searchParams.get('token');
  const resetModel = database.allModels.find((model) => model.modelName === 'PasswordResetToken');
  await resetModel.updateOne(
    { userId: account.user.id },
    { $set: { expiresAt: new Date(Date.now() - 1000) } },
  );
  const result = await api('/auth/reset-password', {
    method: 'POST',
    body: { token, newPassword: 'BuildTrack-New-Password-2!' },
  });
  assert.equal(result.status, 400);
});

test('using one reset token invalidates all outstanding tokens for that account', async () => {
  const account = await register('reset-family');
  await api('/auth/forgot-password', {
    method: 'POST',
    body: { email: account.email },
  });
  const token = new URL(getTestOutbox().at(-1).text.match(/https?:\/\/\S+/)[0])
    .searchParams.get('token');
  const { createOpaqueToken, hashOpaqueToken } = await import('../services/authCrypto.js');
  const otherToken = createOpaqueToken();
  const resetModel = database.allModels.find((model) => model.modelName === 'PasswordResetToken');
  await resetModel.create({
    userId: account.user.id,
    companyId: account.user.companyId,
    tokenHash: hashOpaqueToken(otherToken),
    expiresAt: new Date(Date.now() + 60_000),
  });

  const firstReset = await api('/auth/reset-password', {
    method: 'POST',
    body: { token, newPassword: 'BuildTrack-New-Password-2!' },
  });
  assert.equal(firstReset.status, 200);
  const secondReset = await api('/auth/reset-password', {
    method: 'POST',
    body: { token: otherToken, newPassword: 'BuildTrack-New-Password-3!' },
  });
  assert.equal(secondReset.status, 400);
});

test('password change revokes old access and refresh credentials', async () => {
  const account = await register('change-password');
  await api('/auth/forgot-password', {
    method: 'POST',
    body: { email: account.email },
  });
  const resetToken = new URL(getTestOutbox().at(-1).text.match(/https?:\/\/\S+/)[0])
    .searchParams.get('token');
  const changedPassword = 'BuildTrack-Changed-Password-3!';
  const changed = await api('/auth/change-password', {
    method: 'POST',
    accessToken: account.accessToken,
    refreshCookie: account.refreshCookie,
    body: { currentPassword: password, newPassword: changedPassword },
  });
  assert.equal(changed.status, 200);
  const staleAccess = await api('/auth/me', { accessToken: account.accessToken });
  assert.equal(staleAccess.status, 401);
  const staleRefresh = await api('/auth/refresh', {
    method: 'POST',
    refreshCookie: account.refreshCookie,
  });
  assert.equal(staleRefresh.status, 401);
  const staleReset = await api('/auth/reset-password', {
    method: 'POST',
    body: { token: resetToken, newPassword: 'BuildTrack-New-Password-4!' },
  });
  assert.equal(staleReset.status, 400);
});

test('same-origin protection, auth throttling, and all six RBAC matrices are enforced', async () => {
  const rejectedOrigin = await api('/auth/login', {
    method: 'POST',
    origin: 'https://attacker.example',
    body: { email: 'unknown@example.test', password },
  });
  assert.equal(rejectedOrigin.status, 403);

  const attempts = await Promise.all(Array.from({ length: 6 }, () => api('/auth/forgot-password', {
    method: 'POST',
    body: { email: 'unknown@example.test' },
  })));
  assert.deepEqual(attempts.map(({ status }) => status), [200, 200, 200, 200, 200, 429]);

  assert.deepEqual(
    Object.keys(rolePermissions),
    ['SUPER_ADMIN', 'COMPANY_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'ACCOUNTANT', 'WORKER'],
  );
  assert.equal(hasPermission('SUPER_ADMIN', 'platform:companies:read'), true);
  assert.equal(hasPermission('SUPER_ADMIN', 'users:read'), false);
  assert.equal(hasPermission('COMPANY_ADMIN', 'users:delete'), true);
  assert.equal(hasPermission('PROJECT_MANAGER', 'expenses:create'), false);
  assert.equal(hasPermission('SITE_ENGINEER', 'tasks:update'), true);
  assert.equal(hasPermission('ACCOUNTANT', 'expenses:create'), true);
  assert.equal(hasPermission('WORKER', 'tasks:update'), true);
});

test('platform administration is isolated and company suspension atomically revokes tenant sessions', async () => {
  const tenant = await register('platform');
  const denied = await api('/platform/companies', { accessToken: tenant.accessToken });
  assert.equal(denied.status, 403);

  const { hashPassword } = await import('../services/authCrypto.js');
  const superAdmin = await database.models.users.create({
    fullName: 'Platform Test Admin',
    email: 'platform-admin@example.test',
    passwordHash: await hashPassword(password),
    role: 'SUPER_ADMIN',
    status: 'active',
  });
  const platformLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: superAdmin.email, password },
  });
  assert.equal(platformLogin.status, 200);
  const platformAccessToken = platformLogin.body.data.accessToken;

  const companies = await api('/platform/companies?page=1&limit=10', {
    accessToken: platformAccessToken,
  });
  assert.equal(companies.status, 200);
  assert.equal(companies.body.meta.total, 1);
  const users = await api(`/platform/companies/${tenant.user.companyId}/users`, {
    accessToken: platformAccessToken,
  });
  assert.equal(users.status, 200);
  assert.equal(Object.hasOwn(users.body.data[0], 'passwordHash'), false);

  const suspended = await api(`/platform/companies/${tenant.user.companyId}/status`, {
    method: 'PATCH',
    accessToken: platformAccessToken,
    body: { status: 'inactive' },
  });
  assert.equal(suspended.status, 200);
  const staleAccess = await api('/auth/me', { accessToken: tenant.accessToken });
  assert.equal(staleAccess.status, 401);
  const staleRefresh = await api('/auth/refresh', {
    method: 'POST',
    refreshCookie: tenant.refreshCookie,
  });
  assert.equal(staleRefresh.status, 401);

  const reactivated = await api(`/platform/companies/${tenant.user.companyId}/status`, {
    method: 'PATCH',
    accessToken: platformAccessToken,
    body: { status: 'active' },
  });
  assert.equal(reactivated.status, 200);
  const priorAccessStaysRevoked = await api('/auth/me', { accessToken: tenant.accessToken });
  assert.equal(priorAccessStaysRevoked.status, 401);
});

test('project manager permissions and ownership filters are enforced by the API', async () => {
  const company = await register('manager-permissions');
  const createdUser = await api('/users', {
    method: 'POST',
    accessToken: company.accessToken,
    body: {
      fullName: 'Scoped Project Manager',
      email: `manager-${Date.now()}@example.test`,
      password: 'Manager-Test-Password-1!',
      role: 'PROJECT_MANAGER',
    },
  });
  assert.equal(createdUser.status, 201);

  const managerLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: createdUser.body.data.email, password: 'Manager-Test-Password-1!' },
  });
  assert.equal(managerLogin.status, 200);
  const managerToken = managerLogin.body.data.accessToken;

  const deniedUsers = await api('/users', { accessToken: managerToken });
  assert.equal(deniedUsers.status, 403);
  const deniedExpense = await api('/expenses', {
    method: 'POST',
    accessToken: managerToken,
    body: {
      expenseTitle: 'Unauthorized expense',
      amount: 5,
      category: 'other',
      expenseDate: '2026-03-01',
      paymentMethod: 'cash',
      projectId: '665000000000000000000001',
    },
  });
  assert.equal(deniedExpense.status, 403);

  const project = await api('/projects', {
    method: 'POST',
    accessToken: managerToken,
    body: {
      projectName: 'Manager-owned project',
      projectCode: `MGR-${Date.now()}`,
      description: 'Project created by the authenticated project manager.',
      clientName: 'Manager Client',
      clientEmail: 'manager-client@example.test',
      clientPhone: '+1-555-0140',
      location: 'Manager Test Site',
      address: '140 Manager Road',
      projectType: 'commercial',
      contractAmount: 60000,
      startDate: '2026-01-01',
      expectedEndDate: '2026-12-01',
      budget: 50000,
      priority: 'medium',
      status: 'planning',
    },
  });
  assert.equal(project.status, 201);
  assert.equal(project.body.data.projectManagerId._id, createdUser.body.data._id);
  const managerProjects = await api('/projects', { accessToken: managerToken });
  assert.deepEqual(managerProjects.body.data.map((item) => item._id), [project.body.data._id]);

  const attemptReassignment = await api(`/projects/${project.body.data._id}`, {
    method: 'PUT',
    accessToken: managerToken,
    body: { projectCode: 'REASSIGNED-CODE' },
  });
  assert.equal(attemptReassignment.status, 403);
});

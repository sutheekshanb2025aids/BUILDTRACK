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
] = await Promise.all([
  import('../app.js'),
  import('./testHarness.js'),
  import('../routes/auth.routes.js'),
]);

const password = 'BuildTrack-Test-Password-1!';
let database;
let server;
let apiBase;

async function api(path, { method = 'GET', body, token, cookie } = {}) {
  const headers = { origin: process.env.CLIENT_ORIGIN };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  if (cookie) headers.cookie = cookie;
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

async function register(name) {
  const email = `${name}-${Date.now()}@example.test`;
  const response = await api('/auth/register', {
    method: 'POST',
    body: {
      companyName: `${name} Construction`,
      fullName: `${name} Admin`,
      email,
      phone: '+1-555-0120',
      address: '120 Project Test Road',
      password,
    },
  });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return {
    companyId: response.body.data.user.companyId,
    email,
    token: response.body.data.accessToken,
    user: response.body.data.user,
  };
}

async function createUser(company, role, suffix = role.toLowerCase()) {
  const email = `${suffix}-${Date.now()}@example.test`;
  const result = await api('/users', {
    method: 'POST',
    token: company.token,
    body: {
      fullName: `${suffix} Test User`,
      email,
      password: 'Team-Member-Test-Password-1!',
      role,
      ...(role === 'WORKER' ? { workerId: '665000000000000000000123' } : {}),
    },
  });
  if (result.status !== 201 && role === 'WORKER') {
    return createWorkerUser(company, email, suffix);
  }
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return result.body.data;
}

async function createWorkerUser(company, email, suffix) {
  const worker = await api('/workers', {
    method: 'POST',
    token: company.token,
    body: {
      fullName: `${suffix} Worker`,
      phone: '+1-555-0121',
      designation: 'Site Worker',
      dailyWage: 150,
      joiningDate: '2026-01-01',
    },
  });
  assert.equal(worker.status, 201);
  const user = await api('/users', {
    method: 'POST',
    token: company.token,
    body: {
      fullName: `${suffix} Test User`,
      email,
      password: 'Team-Member-Test-Password-1!',
      role: 'WORKER',
      workerId: worker.body.data._id,
    },
  });
  assert.equal(user.status, 201, JSON.stringify(user.body));
  return user.body.data;
}

async function signIn(email, userPassword = 'Team-Member-Test-Password-1!') {
  const result = await api('/auth/login', {
    method: 'POST',
    body: { email, password: userPassword },
  });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  return result.body.data.accessToken;
}

function projectPayload(managerId, overrides = {}) {
  const unique = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  return {
    projectName: 'Harbor Residential Build',
    projectCode: `HB-${unique}`,
    description: 'Construction of a multi-building residential development.',
    clientName: 'Harbor Development Group',
    clientEmail: 'planning@harbor.example.test',
    clientPhone: '+1-555-0130',
    location: 'North Harbor',
    address: '500 Waterfront Avenue',
    projectType: 'residential',
    contractAmount: 1250000,
    budget: 1100000,
    startDate: '2026-01-15',
    expectedEndDate: '2027-01-15',
    projectManagerId: managerId,
    priority: 'high',
    status: 'planning',
    ...overrides,
  };
}

async function createProject(company, manager, overrides = {}, token = company.token) {
  const response = await api('/projects', {
    method: 'POST',
    token,
    body: projectPayload(manager._id || manager.id, overrides),
  });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return response.body.data;
}

before(async () => {
  database = await startReplicaSetDatabase();
  server = createApp().listen(0);
  await once(server, 'listening');
  apiBase = `http://127.0.0.1:${server.address().port}/api/v1`;
});

beforeEach(async () => {
  await Promise.all(database.allModels.map((model) => model.deleteMany({})));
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

test('creates a fully validated project and records authenticated company, creator, and audit data', async () => {
  const company = await register('project-create');
  const manager = await createUser(company, 'PROJECT_MANAGER');
  const project = await createProject(company, manager);
  assert.equal(project.companyId, company.companyId);
  assert.equal(project.projectManagerId._id, manager._id);
  assert.equal(project.createdBy._id, company.user.id);
  assert.equal(project.progress, 0);
  assert.ok(project.createdAt);
  assert.ok(project.updatedAt);
  assert.equal(Object.hasOwn(project, 'passwordHash'), false);

  const audit = await database.allModels
    .find((model) => model.modelName === 'AuditLog')
    .findOne({ eventType: 'PROJECT_CREATED', resourceId: project._id });
  assert.equal(audit.companyId.toString(), company.companyId);
});

test('company admins create scoped project managers securely and the project manager list is active and tenant-scoped', async () => {
  const company = await register('manager-create');
  const otherCompany = await register('manager-create-other');
  const managerPassword = 'Manager-Secure-Password-9!';
  const managerDetails = {
    fullName: 'New Project Manager',
    email: `new-manager-${Date.now()}@example.test`,
    phone: '+1-555-0188',
    password: managerPassword,
    confirmPassword: managerPassword,
  };

  const unauthenticated = await api('/projects/managers', { method: 'POST', body: managerDetails });
  assert.equal(unauthenticated.status, 401);

  const mismatchedPassword = await api('/projects/managers', {
    method: 'POST',
    token: company.token,
    body: { ...managerDetails, confirmPassword: 'Different-Password-9!' },
  });
  assert.equal(mismatchedPassword.status, 400);

  const invalidPhone = await api('/projects/managers', {
    method: 'POST',
    token: company.token,
    body: { ...managerDetails, phone: 'not-a-phone' },
  });
  assert.equal(invalidPhone.status, 400);

  const created = await api('/projects/managers', {
    method: 'POST',
    token: company.token,
    body: { ...managerDetails, role: 'COMPANY_ADMIN', companyId: otherCompany.companyId },
  });
  assert.equal(created.status, 400);

  const result = await api('/projects/managers', {
    method: 'POST',
    token: company.token,
    body: managerDetails,
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  assert.equal(result.body.data.role, 'PROJECT_MANAGER');
  assert.equal(result.body.data.status, 'active');
  assert.equal(result.body.data.companyId, company.companyId);
  assert.equal(result.body.data.email, managerDetails.email.toLowerCase());
  for (const secret of ['password', 'confirmPassword', 'passwordHash']) {
    assert.equal(Object.hasOwn(result.body.data, secret), false);
  }

  const stored = await database.models.users.findById(result.body.data._id).select('+passwordHash').lean();
  assert.notEqual(stored.passwordHash, managerPassword);
  const { verifyPassword } = await import('../services/authCrypto.js');
  assert.equal(await verifyPassword(managerPassword, stored.passwordHash), true);

  const duplicate = await api('/projects/managers', {
    method: 'POST',
    token: company.token,
    body: managerDetails,
  });
  assert.equal(duplicate.status, 409);

  const inactive = await api('/users', {
    method: 'POST',
    token: company.token,
    body: {
      fullName: 'Inactive Project Manager',
      email: `inactive-manager-${Date.now()}@example.test`,
      password: 'Inactive-Manager-Password-9!',
      role: 'PROJECT_MANAGER',
      status: 'inactive',
    },
  });
  assert.equal(inactive.status, 201);

  const outsiderManager = await createUser(otherCompany, 'PROJECT_MANAGER');
  const managers = await api('/projects/managers', { token: company.token });
  assert.deepEqual(managers.body.data.map((manager) => manager._id), [result.body.data._id]);
  assert.ok(!managers.body.data.some((manager) => manager._id === inactive.body.data._id));
  assert.ok(!managers.body.data.some((manager) => manager._id === outsiderManager._id));

  const audit = await database.allModels
    .find((model) => model.modelName === 'AuditLog')
    .findOne({ eventType: 'USER_ROLE_CHANGED', resourceId: result.body.data._id });
  assert.ok(audit);

  const project = await createProject(company, result.body.data);
  assert.equal(project.projectManagerId._id, result.body.data._id);

  const invalidManager = await api('/projects', {
    method: 'POST',
    token: company.token,
    body: projectPayload('not-an-object-id'),
  });
  assert.equal(invalidManager.status, 400);

  const missingManager = await api('/projects', {
    method: 'POST',
    token: company.token,
    body: projectPayload('665000000000000000000123'),
  });
  assert.equal(missingManager.status, 400);

  const inactiveManager = await api('/projects', {
    method: 'POST',
    token: company.token,
    body: projectPayload(inactive.body.data._id),
  });
  assert.equal(inactiveManager.status, 400);

  const crossCompanyManager = await api('/projects', {
    method: 'POST',
    token: company.token,
    body: projectPayload(outsiderManager._id),
  });
  assert.equal(crossCompanyManager.status, 400);

  const managerToken = await signIn(managerDetails.email, managerPassword);
  const forbidden = await api('/projects/managers', {
    method: 'POST',
    token: managerToken,
    body: {
      ...managerDetails,
      email: `forbidden-${Date.now()}@example.test`,
    },
  });
  assert.equal(forbidden.status, 403);
});

test('requires complete project fields and rejects invalid amounts, contacts, and date ranges', async () => {
  const company = await register('project-validation');
  const manager = await createUser(company, 'PROJECT_MANAGER');
  const valid = projectPayload(manager._id);

  const missing = await api('/projects', {
    method: 'POST',
    token: company.token,
    body: { projectName: valid.projectName },
  });
  assert.equal(missing.status, 400);
  assert.ok(missing.body.errors.some((issue) => issue.path === 'projectCode'));

  for (const invalid of [
    { budget: -1 },
    { contractAmount: 'NaN' },
    { clientEmail: 'bad-email' },
    { clientPhone: 'letters-only' },
    { progress: 101 },
    { startDate: '2026-01-16', expectedEndDate: '2026-01-15' },
    { projectType: 'unlisted' },
  ]) {
    const result = await api('/projects', {
      method: 'POST',
      token: company.token,
      body: projectPayload(manager._id, invalid),
    });
    assert.equal(result.status, 400, JSON.stringify(invalid));
  }

  const spoofedCompany = await api('/projects', {
    method: 'POST',
    token: company.token,
    body: { ...valid, companyId: '665000000000000000000001' },
  });
  assert.equal(spoofedCompany.status, 400);
});

test('project codes are unique per company and list filters, search, pagination, sorting, and summary are server-side', async () => {
  const company = await register('project-list');
  const otherCompany = await register('project-list-other');
  const manager = await createUser(company, 'PROJECT_MANAGER');
  const otherManager = await createUser(otherCompany, 'PROJECT_MANAGER');
  const initial = projectPayload(manager._id, { projectCode: 'UNIQUE-CODE' });
  const first = await createProject(company, manager, initial);

  const duplicate = await api('/projects', {
    method: 'POST',
    token: company.token,
    body: projectPayload(manager._id, { projectCode: 'unique-code' }),
  });
  assert.equal(duplicate.status, 409);

  const sameCodeOtherTenant = await createProject(
    otherCompany,
    otherManager,
    projectPayload(otherManager._id, { projectCode: 'UNIQUE-CODE' }),
  );
  assert.equal(sameCodeOtherTenant.companyId, otherCompany.companyId);

  await createProject(company, manager, {
    projectName: 'Commercial Warehouse',
    projectCode: 'WH-100',
    projectType: 'commercial',
    priority: 'critical',
    status: 'active',
    budget: 2200000,
    expectedEndDate: '2027-05-01',
  });

  const filtered = await api('/projects?search=warehouse&status=active&projectType=commercial&priority=critical', {
    token: company.token,
  });
  assert.equal(filtered.body.meta.total, 1);
  assert.equal(filtered.body.data[0].projectName, 'Commercial Warehouse');

  const page = await api('/projects?page=1&limit=1&sort=budget&sortOrder=desc', {
    token: company.token,
  });
  assert.equal(page.body.data.length, 1);
  assert.equal(page.body.meta.total, 2);
  assert.equal(page.body.data[0].budget, 2200000);

  const managers = await api('/projects/managers', { token: company.token });
  assert.equal(managers.body.data.length, 1);
  assert.equal(managers.body.data[0]._id, manager._id);

  const summary = await api('/projects/summary', { token: company.token });
  assert.deepEqual(summary.body.data, {
    totalProjects: 2,
    activeProjects: 1,
    planningProjects: 1,
    completedProjects: 0,
    onHoldProjects: 0,
    totalBudget: 3300000,
  });

  const fetched = await api(`/projects/${first._id}`, { token: company.token });
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.data.clientName, 'Harbor Development Group');
});

test('updates project fields and progress without automatically changing project status', async () => {
  const company = await register('project-update');
  const manager = await createUser(company, 'PROJECT_MANAGER');
  const project = await createProject(company, manager);

  const update = await api(`/projects/${project._id}`, {
    method: 'PUT',
    token: company.token,
    body: { clientName: 'Updated Harbor Client', status: 'active' },
  });
  assert.equal(update.status, 200);
  assert.equal(update.body.data.clientName, 'Updated Harbor Client');
  assert.equal(update.body.data.status, 'active');

  const progress = await api(`/projects/${project._id}/progress`, {
    method: 'PATCH',
    token: company.token,
    body: { progress: 100 },
  });
  assert.equal(progress.status, 200);
  assert.equal(progress.body.data.progress, 100);
  assert.equal(progress.body.data.status, 'active');

  for (const value of [-1, 101, 'not-a-number']) {
    const invalid = await api(`/projects/${project._id}/progress`, {
      method: 'PATCH',
      token: company.token,
      body: { progress: value },
    });
    assert.equal(invalid.status, 400);
  }

  const invalidDateUpdate = await api(`/projects/${project._id}`, {
    method: 'PUT',
    token: company.token,
    body: { startDate: '2027-02-01' },
  });
  assert.equal(invalidDateUpdate.status, 400);
  const protectedUpdate = await api(`/projects/${project._id}`, {
    method: 'PUT',
    token: company.token,
    body: { createdBy: manager._id },
  });
  assert.equal(protectedUpdate.status, 400);

  const audits = await database.allModels
    .find((model) => model.modelName === 'AuditLog')
    .find({ resourceId: project._id })
    .select('eventType');
  assert.ok(audits.some((entry) => entry.eventType === 'PROJECT_UPDATED'));
  assert.ok(audits.some((entry) => entry.eventType === 'PROJECT_PROGRESS_UPDATED'));
});

test('project teams assign eligible same-company users once and support safe removal', async () => {
  const company = await register('project-team');
  const otherCompany = await register('project-team-other');
  const manager = await createUser(company, 'PROJECT_MANAGER');
  const member = await createUser(company, 'SITE_ENGINEER');
  const outsider = await createUser(otherCompany, 'SITE_ENGINEER');
  const project = await createProject(company, manager);

  const eligible = await api(`/projects/${project._id}/team/eligible`, { token: company.token });
  assert.ok(eligible.body.data.some((user) => user._id === member._id));
  assert.ok(!eligible.body.data.some((user) => user._id === outsider._id));

  const added = await api(`/projects/${project._id}/team`, {
    method: 'POST',
    token: company.token,
    body: { userId: member._id },
  });
  assert.equal(added.status, 201);
  assert.equal(added.body.data.members.length, 1);
  assert.deepEqual(
    {
      fullName: added.body.data.members[0].fullName,
      email: added.body.data.members[0].email,
      role: added.body.data.members[0].role,
    },
    { fullName: member.fullName, email: member.email, role: member.role },
  );

  const duplicate = await api(`/projects/${project._id}/team`, {
    method: 'POST',
    token: company.token,
    body: { userId: member._id },
  });
  assert.equal(duplicate.status, 409);

  const crossCompany = await api(`/projects/${project._id}/team`, {
    method: 'POST',
    token: company.token,
    body: { userId: outsider._id },
  });
  assert.equal(crossCompany.status, 400);
  const updatedMember = await database.models.users.findById(member._id).lean();
  assert.ok(updatedMember.assignedProjectIds.some((id) => id.toString() === project._id));

  const removed = await api(`/projects/${project._id}/team/${member._id}`, {
    method: 'DELETE',
    token: company.token,
  });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.data.members.length, 0);
  const removeAudit = await database.allModels
    .find((model) => model.modelName === 'AuditLog')
    .findOne({ eventType: 'PROJECT_TEAM_MEMBER_REMOVED', resourceId: project._id });
  assert.ok(removeAudit);
});

test('deletion checks task and expense references and deletes only unreferenced projects', async () => {
  const company = await register('project-delete');
  const manager = await createUser(company, 'PROJECT_MANAGER');
  const project = await createProject(company, manager);

  const deniedManagerDelete = await api(`/projects/${project._id}`, {
    method: 'DELETE',
    token: await signIn(manager.email),
  });
  assert.equal(deniedManagerDelete.status, 403);

  const projectId = new database.mongoose.Types.ObjectId(project._id);
  await database.models.tasks.create({
    taskName: 'Referenced site task',
    projectId,
    startDate: '2026-02-01',
    dueDate: '2026-02-05',
    companyId: new database.mongoose.Types.ObjectId(company.companyId),
  });
  const blocked = await api(`/projects/${project._id}`, {
    method: 'DELETE',
    token: company.token,
  });
  assert.equal(blocked.status, 409);

  await database.models.tasks.deleteMany({ projectId });
  await database.models.expenses.create({
    expenseTitle: 'Referenced project expense',
    amount: 10,
    category: 'other',
    expenseDate: '2026-02-01',
    paymentMethod: 'cash',
    projectId,
    companyId: new database.mongoose.Types.ObjectId(company.companyId),
    recordedBy: new database.mongoose.Types.ObjectId(company.user.id),
  });
  const expenseBlocked = await api(`/projects/${project._id}`, {
    method: 'DELETE',
    token: company.token,
  });
  assert.equal(expenseBlocked.status, 409);
  await database.models.expenses.deleteMany({ projectId });

  const removed = await api(`/projects/${project._id}`, {
    method: 'DELETE',
    token: company.token,
  });
  assert.equal(removed.status, 200);
  const missing = await api(`/projects/${project._id}`, { token: company.token });
  assert.equal(missing.status, 404);
  const audit = await database.allModels
    .find((model) => model.modelName === 'AuditLog')
    .findOne({ eventType: 'PROJECT_DELETED', resourceId: project._id });
  assert.ok(audit);
});

test('role and tenant boundaries restrict managers, engineers, accountants, workers, and unauthenticated callers', async () => {
  const company = await register('project-roles');
  const outsiderCompany = await register('project-roles-other');
  const manager = await createUser(company, 'PROJECT_MANAGER');
  const otherManager = await createUser(company, 'PROJECT_MANAGER', 'second-manager');
  const engineer = await createUser(company, 'SITE_ENGINEER');
  const accountant = await createUser(company, 'ACCOUNTANT');
  const worker = await createWorkerUser(company, `worker-${Date.now()}@example.test`, 'worker');
  const project = await createProject(company, manager);
  const secondProject = await createProject(company, otherManager, { projectCode: 'OTHER-MANAGER' });
  const otherProject = await createProject(outsiderCompany, await createUser(outsiderCompany, 'PROJECT_MANAGER'));

  await api(`/projects/${project._id}/team`, {
    method: 'POST',
    token: company.token,
    body: { userId: engineer._id },
  });
  await api(`/projects/${project._id}/team`, {
    method: 'POST',
    token: company.token,
    body: { userId: worker._id },
  });
  const engineerRecord = await database.models.users.findById(engineer._id);
  engineerRecord.assignedProjectIds.push(secondProject._id);
  await engineerRecord.save();

  const managerToken = await signIn(manager.email);
  const managerList = await api('/projects', { token: managerToken });
  assert.deepEqual(managerList.body.data.map((item) => item._id), [project._id]);
  const foreignManagerProject = await api(`/projects/${secondProject._id}`, { token: managerToken });
  assert.equal(foreignManagerProject.status, 404);
  const reassignment = await api(`/projects/${project._id}`, {
    method: 'PUT',
    token: managerToken,
    body: { projectManagerId: otherManager._id },
  });
  assert.equal(reassignment.status, 403);
  const managerDelete = await api(`/projects/${project._id}`, { method: 'DELETE', token: managerToken });
  assert.equal(managerDelete.status, 403);
  const teamAssignment = await api(`/projects/${project._id}/team`, {
    method: 'POST',
    token: managerToken,
    body: { userId: otherManager._id },
  });
  assert.equal(teamAssignment.status, 201);

  const engineerToken = await signIn(engineer.email);
  const engineerList = await api('/projects', { token: engineerToken });
  assert.equal(engineerList.body.meta.total, 2);
  const engineerUpdate = await api(`/projects/${project._id}`, {
    method: 'PUT',
    token: engineerToken,
    body: { projectName: 'Unauthorized edit' },
  });
  assert.equal(engineerUpdate.status, 403);

  const accountantToken = await signIn(accountant.email);
  const accountantDetail = await api(`/projects/${project._id}`, { token: accountantToken });
  assert.equal(accountantDetail.status, 200);
  const accountantUpdate = await api(`/projects/${project._id}`, {
    method: 'PUT',
    token: accountantToken,
    body: { projectName: 'Unauthorized accountant edit' },
  });
  assert.equal(accountantUpdate.status, 403);

  const workerToken = await signIn(worker.email);
  const workerDetail = await api(`/projects/${project._id}`, { token: workerToken });
  assert.equal(workerDetail.status, 200);
  const workerList = await api('/projects', { token: workerToken });
  assert.equal(workerList.body.meta.total, 1);
  const workerUpdate = await api(`/projects/${project._id}`, {
    method: 'PUT',
    token: workerToken,
    body: { projectName: 'Unauthorized worker edit' },
  });
  assert.equal(workerUpdate.status, 403);

  const unauthenticated = await api('/projects');
  assert.equal(unauthenticated.status, 401);
  const crossTenant = await api(`/projects/${otherProject._id}`, { token: company.token });
  assert.equal(crossTenant.status, 404);
  const mismatchedScope = await api(`/projects?companyId=${outsiderCompany.companyId}`, { token: company.token });
  assert.equal(mismatchedScope.status, 403);
});

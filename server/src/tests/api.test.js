import assert from 'node:assert/strict';
import { once } from 'node:events';
import test, { after, before, beforeEach } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS = '1500';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-only-for-isolated-auth-tests-123456789';
process.env.CLIENT_ORIGIN = 'http://127.0.0.1:5173';

const [
  { getDatabaseStatus },
  { createApp },
  { startReplicaSetDatabase },
  { authRateLimiters },
  { withMongoTransaction },
] =
  await Promise.all([
    import('../config/database.js'),
    import('../app.js'),
    import('./testHarness.js'),
    import('../routes/auth.routes.js'),
    import('../services/transactionService.js'),
  ]);

test('transaction service returns an actionable error for standalone MongoDB', async () => {
  const connection = {
    startSession: async () => ({
      withTransaction: async () => {
        throw new Error('This MongoDB deployment does not support retryable writes');
      },
      endSession: async () => {},
    }),
  };
  await assert.rejects(
    withMongoTransaction(async () => {}, connection),
    (error) => error.statusCode === 503 && /replica set or mongos/.test(error.message),
  );
});

let server;
let apiBase;
let database;
let defaultAccessToken;
let defaultRefreshCookie;

async function api(path, { method = 'GET', body, accessToken = defaultAccessToken, refreshCookie = defaultRefreshCookie } = {}) {
  const headers = { origin: process.env.CLIENT_ORIGIN };
  if (body) headers['content-type'] = 'application/json';
  if (accessToken) headers.authorization = `Bearer ${accessToken}`;
  if (refreshCookie) headers.cookie = refreshCookie;
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = response.headers.get('set-cookie');
  return {
    status: response.status,
    body: await response.json(),
    setCookie: setCookie?.split(';')[0],
  };
}

async function createCompany(suffix = 'one') {
  const email = `admin-${suffix}-${Date.now()}@example.test`;
  const result = await api('/auth/register', {
    method: 'POST',
    body: {
      companyName: `Test Company ${suffix}`,
      fullName: `Test Admin ${suffix}`,
      email,
      phone: '+1-555-0100',
      address: '100 Test Street',
      password: 'BuildTrack-Test-Password-1!',
    },
  });
  assert.equal(result.status, 201);
  defaultAccessToken = result.body.data.accessToken;
  defaultRefreshCookie = result.setCookie;
  return {
    _id: result.body.data.user.companyId,
    email,
    accessToken: result.body.data.accessToken,
    refreshCookie: result.setCookie,
    user: result.body.data.user,
  };
}

async function createTenantRecords(company) {
  const scoped = `?companyId=${company._id}`;
  const userResult = await api('/users', {
    method: 'POST',
    body: {
      fullName: 'Test Project Manager',
      email: `manager-${company._id}@example.test`,
      password: 'Manager-Test-Password-1!',
      role: 'PROJECT_MANAGER',
    },
    accessToken: company.accessToken,
  });
  assert.equal(userResult.status, 201);
  assert.equal(Object.hasOwn(userResult.body.data, 'passwordHash'), false);

  const projectResult = await api('/projects', {
    method: 'POST',
    body: {
      projectName: 'Foundation Upgrade',
      projectCode: `FOUND-${company._id.slice(-6)}`,
      description: 'A comprehensive foundation repair project for tenant isolation tests.',
      clientName: 'Example Client',
      clientEmail: 'client@example.test',
      clientPhone: '+1-555-0118',
      location: 'Test Site',
      address: '10 Test Avenue',
      projectType: 'commercial',
      contractAmount: 300000,
      startDate: '2026-01-10',
      expectedEndDate: '2026-12-10',
      budget: 250000,
      status: 'active',
      priority: 'high',
      projectManagerId: userResult.body.data._id,
    },
    accessToken: company.accessToken,
  });
  assert.equal(projectResult.status, 201);

  const workerResult = await api('/workers', {
    method: 'POST',
    body: {
      fullName: 'Test Worker',
      phone: '+1-555-0101',
      designation: 'Mason',
      dailyWage: 180,
      joiningDate: '2026-02-01',
      companyId: company._id,
    },
    accessToken: company.accessToken,
  });
  assert.equal(workerResult.status, 201);

  const materialResult = await api('/materials', {
    method: 'POST',
    body: {
      materialName: 'Cement',
      category: 'Building',
      unit: 'bag',
      quantity: 75,
      minimumStock: 10,
      unitPrice: 8.5,
      companyId: company._id,
    },
    accessToken: company.accessToken,
  });
  assert.equal(materialResult.status, 201);

  const expenseResult = await api('/expenses', {
    method: 'POST',
    body: {
      expenseTitle: 'Cement delivery',
      amount: 637.5,
      category: 'materials',
      expenseDate: '2026-03-01',
      paymentMethod: 'bank-transfer',
      projectId: projectResult.body.data._id,
      companyId: company._id,
    },
    accessToken: company.accessToken,
  });
  assert.equal(expenseResult.status, 201);

  const taskResult = await api('/tasks', {
    method: 'POST',
    body: {
      taskName: 'Pour foundation',
      projectId: projectResult.body.data._id,
      assignedWorkerIds: [workerResult.body.data._id],
      startDate: '2026-03-10',
      dueDate: '2026-03-15',
      priority: 'high',
      companyId: company._id,
    },
    accessToken: company.accessToken,
  });
  assert.equal(taskResult.status, 201);

  return {
    scoped,
    company,
    user: userResult.body.data,
    project: projectResult.body.data,
    worker: workerResult.body.data,
    material: materialResult.body.data,
    expense: expenseResult.body.data,
    task: taskResult.body.data,
  };
}

before(async () => {
  database = await startReplicaSetDatabase();
  server = createApp().listen(0);
  await once(server, 'listening');
  apiBase = `http://127.0.0.1:${server.address().port}/api/v1`;
});

beforeEach(async () => {
  for (const model of database.allModels) {
    await model.deleteMany({});
  }
  defaultAccessToken = undefined;
  defaultRefreshCookie = undefined;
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

test('database connection status, failure handling, and health endpoint', async () => {
  assert.equal(getDatabaseStatus(), 'connected');

  await database.disconnectDatabase();
  await assert.rejects(
    database.connectDatabase('mongodb://127.0.0.1:1/buildtrack_connection_failure', {
      serverSelectionTimeoutMS: 150,
    }),
  );
  assert.equal(getDatabaseStatus(), 'disconnected');
  const unavailableHealth = await api('/health');
  assert.equal(unavailableHealth.status, 503);
  assert.equal(unavailableHealth.body.data.status, 'degraded');
  await database.connectDatabase(database.uri, { serverSelectionTimeoutMS: 1500 });

  const result = await api('/health');
  assert.equal(result.status, 200);
  assert.equal(result.body.data.database, 'connected');
});

test('all seven resource APIs create, read, update, and safely delete records', async () => {
  const company = await createCompany('crud');
  const records = await createTenantRecords(company);
  const { scoped } = records;

  const operations = [
    ['users', records.user, { fullName: 'Updated Project Manager' }, 'fullName'],
    ['projects', records.project, { progress: 35 }, 'progress'],
    ['workers', records.worker, { designation: 'Senior Mason' }, 'designation'],
    ['materials', records.material, { quantity: 60 }, 'quantity'],
    ['expenses', records.expense, { amount: 650 }, 'amount'],
    ['tasks', records.task, { completionPercentage: 25 }, 'completionPercentage'],
  ];

  const companyList = await api('/companies');
  assert.equal(companyList.status, 200);
  assert.equal(companyList.body.data.length, 1);
  assert.equal(companyList.body.meta.total, 1);

  const companyRead = await api(`/companies/${company._id}`);
  assert.equal(companyRead.status, 200);
  const selfDisable = await api(`/companies/${company._id}`, {
    method: 'PUT',
    body: { status: 'inactive' },
  });
  assert.equal(selfDisable.status, 400);
  const companyUpdated = await api(`/companies/${company._id}`, {
    method: 'PUT',
    body: { address: '101 Test Street' },
  });
  assert.equal(companyUpdated.body.data.address, '101 Test Street');

  for (const [resource, item, update, field] of operations) {
    const listed = await api(`/${resource}${scoped}`);
    assert.equal(listed.status, 200, `${resource} list`);
    const expectedCount = resource === 'users' ? 2 : 1;
    assert.equal(listed.body.data.length, expectedCount, `${resource} result count`);
    assert.equal(listed.body.meta.total, expectedCount, `${resource} total`);
    if (resource === 'users') {
      assert.equal(Object.hasOwn(listed.body.data[0], 'passwordHash'), false);
    }

    const fetched = await api(`/${resource}/${item._id}${scoped}`);
    assert.equal(fetched.status, 200, `${resource} get by id`);
    assert.equal(fetched.body.data._id, item._id);
    if (resource === 'users') {
      assert.equal(Object.hasOwn(fetched.body.data, 'passwordHash'), false);
    }

    const updated = await api(`/${resource}/${item._id}${scoped}`, { method: 'PUT', body: update });
    assert.equal(updated.status, 200, `${resource} update`);
    assert.equal(updated.body.data[field], Object.values(update)[0]);
  }

  const remove = async (resource, id) => {
    const result = await api(`/${resource}/${id}${scoped}`, { method: 'DELETE' });
    assert.equal(result.status, 200, `${resource} delete`);
  };
  await remove('tasks', records.task._id);
  await remove('expenses', records.expense._id);
  await remove('projects', records.project._id);
  await remove('workers', records.worker._id);
  await remove('materials', records.material._id);
  await remove('users', records.user._id);

  const companyDelete = await api(`/companies/${company._id}`, { method: 'DELETE' });
  assert.equal(companyDelete.status, 403);
});

test('validation, missing records, duplicate data, and referential integrity return clear errors', async () => {
  const invalidCompany = await api('/auth/register', {
    method: 'POST',
    body: {
      companyName: 'Bad Email Company',
      email: 'not-an-email',
      fullName: 'Invalid Registration',
      phone: '+1-555-0103',
      address: '300 Test Street',
      password: 'BuildTrack-Test-Password-1!',
    },
  });
  assert.equal(invalidCompany.status, 400);
  assert.equal(invalidCompany.body.success, false);
  assert.ok(invalidCompany.body.errors.length > 0);

  const company = await createCompany('invalids');
  const registration = {
    companyName: 'Unique Email Company',
    fullName: 'Unique Email Admin',
    email: `unique-${Date.now()}@example.test`,
    phone: '+1-555-0104',
    address: '400 Test Street',
    password: 'BuildTrack-Test-Password-1!',
  };
  const first = await api('/auth/register', {
    method: 'POST',
    body: registration,
  });
  const duplicate = await api('/auth/register', {
    method: 'POST',
    body: registration,
  });
  assert.equal(first.status, 201);
  assert.equal(duplicate.status, 409);

  const badWorker = await api('/workers', {
    method: 'POST',
    body: {
      fullName: 'Invalid Wage Worker',
      phone: '+1-555-0106',
      designation: 'Laborer',
      dailyWage: -5,
      joiningDate: '2026-01-01',
      companyId: company._id,
    },
  });
  assert.equal(badWorker.status, 400);

  const invalidDateProject = await api('/projects', {
    method: 'POST',
    body: {
      projectName: 'Invalid Date Project',
      projectCode: 'INVALID-DATE',
      location: 'Test Site',
      startDate: '2026-02-31',
      expectedEndDate: '2026-12-01',
      budget: null,
      companyId: company._id,
    },
  });
  assert.equal(invalidDateProject.status, 400);

  const missing = await api(`/projects/000000000000000000000000?companyId=${company._id}`);
  assert.equal(missing.status, 404);
  const invalidId = await api(`/projects/not-an-id?companyId=${company._id}`);
  assert.equal(invalidId.status, 400);

  const orphanExpense = await api('/expenses', {
    method: 'POST',
    body: {
      expenseTitle: 'Invalid project expense',
      amount: 10,
      category: 'other',
      expenseDate: '2026-01-01',
      paymentMethod: 'cash',
      projectId: '000000000000000000000000',
      companyId: company._id,
      recordedBy: '000000000000000000000000',
    },
  });
  assert.equal(orphanExpense.status, 400);
});

test('pagination, search, filters, tenant scoping, and delete protection behave as expected', async () => {
  const companyOne = await createCompany('tenant-a');
  const companyTwo = await createCompany('tenant-b');
  const tenantOne = await createTenantRecords(companyOne);
  const tenantTwo = await createTenantRecords(companyTwo);

  const secondProject = await api('/projects', {
    method: 'POST',
    body: {
      projectName: 'Road Resurfacing',
      projectCode: `ROAD-${companyOne._id.slice(-6)}`,
      description: 'Road resurfacing project used for pagination tests.',
      clientName: 'Road Client',
      clientEmail: 'road-client@example.test',
      clientPhone: '+1-555-0119',
      location: 'North Test Road',
      address: 'North Test Road',
      projectType: 'infrastructure',
      contractAmount: 100000,
      startDate: '2026-04-01',
      expectedEndDate: '2026-11-01',
      budget: 90000,
      status: 'planning',
      priority: 'medium',
      projectManagerId: tenantOne.user._id,
    },
    accessToken: companyOne.accessToken,
  });
  assert.equal(secondProject.status, 201);

  const page = await api(`/projects?companyId=${companyOne._id}&page=1&limit=1`, { accessToken: companyOne.accessToken });
  assert.equal(page.body.data.length, 1);
  assert.equal(page.body.meta.total, 2);
  assert.equal(page.body.meta.totalPages, 2);

  const search = await api(`/projects?companyId=${companyOne._id}&search=Foundation&status=active`, { accessToken: companyOne.accessToken });
  assert.equal(search.body.data.length, 1);
  assert.equal(search.body.data[0].projectName, 'Foundation Upgrade');
  const sorted = await api(`/projects?companyId=${companyOne._id}&sortBy=projectName&sortOrder=asc`, { accessToken: companyOne.accessToken });
  assert.equal(sorted.body.data[0].projectName, 'Foundation Upgrade');
  const invalidSort = await api(`/projects?companyId=${companyOne._id}&sortBy=passwordHash`, { accessToken: companyOne.accessToken });
  assert.equal(invalidSort.status, 400);

  const crossTenantRead = await api(`/projects/${tenantOne.project._id}?companyId=${companyTwo._id}`, {
    accessToken: companyOne.accessToken,
  });
  assert.equal(crossTenantRead.status, 403);
  const crossTenantReference = await api('/expenses', {
    method: 'POST',
    body: {
      expenseTitle: 'Cross-company project reference',
      amount: 10,
      category: 'other',
      expenseDate: '2026-01-01',
      paymentMethod: 'cash',
      projectId: tenantTwo.project._id,
      companyId: companyOne._id,
      recordedBy: tenantOne.user._id,
    },
    accessToken: companyOne.accessToken,
  });
  assert.equal(crossTenantReference.status, 400);

  const otherTenantList = await api(`/projects?companyId=${companyTwo._id}`, { accessToken: companyTwo.accessToken });
  assert.equal(otherTenantList.body.data.length, 1);
  assert.equal(otherTenantList.body.data[0]._id, tenantTwo.project._id);

  const protectedDelete = await api(`/companies/${companyOne._id}`, { method: 'DELETE', accessToken: companyOne.accessToken });
  assert.equal(protectedDelete.status, 403);

  const { resources } = await import('../config/resources.js');
  const { createResourceService } = await import('../services/resourceService.js');
  const service = createResourceService('projects', resources.projects);
  const scopedItems = await service.list({
    query: { page: 1, limit: 20, sortOrder: 'desc' },
    companyId: companyTwo._id,
    auth: { role: 'COMPANY_ADMIN', userId: companyTwo.user.id, companyId: companyTwo._id },
  });
  assert.deepEqual(scopedItems.items.map((item) => item._id.toString()), [tenantTwo.project._id]);
});

test('data APIs require authenticated context and tenant scope cannot be selected by request', async () => {
  const { resolveTenantScope } = await import('../services/tenantScope.js');
  const unauthenticated = await api('/companies', { accessToken: null });
  assert.equal(unauthenticated.status, 401);

  const companyId = new database.mongoose.Types.ObjectId().toString();
  assert.equal(resolveTenantScope({ auth: { role: 'COMPANY_ADMIN', companyId } }, undefined), companyId);
  assert.throws(
    () => resolveTenantScope(
      { auth: { role: 'COMPANY_ADMIN', companyId } },
      new database.mongoose.Types.ObjectId().toString(),
    ),
    { statusCode: 403 },
  );
  assert.throws(
    () => resolveTenantScope({ auth: { role: 'SUPER_ADMIN', companyId: null } }, companyId),
    { statusCode: 403 },
  );
});

test('schemas reject invalid dates, enums, and numeric model values', async () => {
  const company = new database.mongoose.Types.ObjectId();
  const invalidWorker = new database.models.workers({
    fullName: 'Bad Worker',
    phone: '5550100',
    designation: 'Mason',
    dailyWage: -1,
    joiningDate: '2026-01-01',
    companyId: company,
  });
  await assert.rejects(invalidWorker.validate(), (error) => {
    assert.ok(error.errors.dailyWage);
    return true;
  });

  const invalidTask = new database.models.tasks({
    taskName: 'Wrong date order',
    projectId: new database.mongoose.Types.ObjectId(),
    startDate: '2026-06-02',
    dueDate: '2026-06-01',
    priority: 'highest',
    companyId: company,
  });
  await assert.rejects(invalidTask.validate(), (error) => {
    assert.ok(error.errors.dueDate);
    assert.ok(error.errors.priority);
    return true;
  });
});

const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('../src/config/env');
const app = require('../src/app');
const {
  User,
  LawyerApplication,
  Case,
  CaseEntry
} = require('../src/models');
const { ROLES, APPLICATION_STATUS } = require('../src/constants');

describe('Phase 4 AI Petition History Tracker — HTTP/Service Unit-Integration Suite (Offline DB Spy)', () => {
  const OWNER_ID = '11111111-1111-4111-8111-111111111111';
  const ASSOCIATE_ID = '22222222-2222-4222-8222-222222222222';
  const OTHER_LAWYER_ID = '33333333-3333-4333-8333-333333333333';
  const CLIENT_ID = '44444444-4444-4444-8444-444444444444';
  const ADMIN_ID = '55555555-5555-4555-8555-555555555555';

  const CASE_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const CASE_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const EMPTY_CASE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const MISSING_CASE_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  const sign = (id, role) =>
    jwt.sign({ id, role }, config.jwtSecret, { expiresIn: '1h' });

  const ownerToken = sign(OWNER_ID, ROLES.LAWYER);
  const associateToken = sign(ASSOCIATE_ID, ROLES.LAWYER);
  const otherLawyerToken = sign(OTHER_LAWYER_ID, ROLES.LAWYER);
  const clientToken = sign(CLIENT_ID, ROLES.CLIENT);
  const adminToken = sign(ADMIN_ID, ROLES.ADMIN);

  const originalFetch = global.fetch;

  const usersById = {
    [OWNER_ID]: { id: OWNER_ID, name: 'Advocate Tariq', role: ROLES.LAWYER, isActive: true },
    [ASSOCIATE_ID]: { id: ASSOCIATE_ID, name: 'Advocate Bilal', role: ROLES.LAWYER, isActive: true },
    [OTHER_LAWYER_ID]: { id: OTHER_LAWYER_ID, name: 'Advocate Rival', role: ROLES.LAWYER, isActive: true },
    [CLIENT_ID]: { id: CLIENT_ID, name: 'Litigant Nadeem', role: ROLES.CLIENT, isActive: true },
    [ADMIN_ID]: { id: ADMIN_ID, name: 'Admin User', role: ROLES.ADMIN, isActive: true }
  };

  const casesById = {
    [CASE_A_ID]: { id: CASE_A_ID, lawyerId: OWNER_ID, assignedLawyerId: ASSOCIATE_ID, clientId: CLIENT_ID },
    [CASE_B_ID]: { id: CASE_B_ID, lawyerId: OTHER_LAWYER_ID, assignedLawyerId: null, clientId: null },
    [EMPTY_CASE_ID]: { id: EMPTY_CASE_ID, lawyerId: OWNER_ID, assignedLawyerId: null, clientId: null }
  };

  const entriesByCaseId = {
    [CASE_A_ID]: [
      {
        id: 'e2',
        caseId: CASE_A_ID,
        entryDate: '2026-10-28',
        entryType: 'order',
        title: 'Interim Stay Granted',
        body: 'Arguments heard. Stay order granted until 12-11-2026. Next date fixed for issues.',
        visibility: 'private'
      },
      {
        id: 'e1',
        caseId: CASE_A_ID,
        entryDate: '2026-10-10',
        entryType: 'petition',
        title: 'Plaint Filed Under Section 9 CPC',
        body: 'Suit filed and notice issued to defendant.',
        visibility: 'shared'
      }
    ],
    [CASE_B_ID]: [
      {
        id: 'e3',
        caseId: CASE_B_ID,
        entryDate: '2026-10-29',
        entryType: 'order',
        title: 'OTHER_CASE_SECRET_TITLE',
        body: 'Bail petition reserved in FIR 888/2026.',
        visibility: 'private'
      }
    ],
    [EMPTY_CASE_ID]: []
  };

  beforeEach(() => {
    jest.spyOn(User, 'findByPk').mockImplementation(async (id) => usersById[id] || null);
    jest.spyOn(LawyerApplication, 'findOne').mockImplementation(async ({ where }) => {
      const uid = where?.userId;
      if ([OWNER_ID, ASSOCIATE_ID, OTHER_LAWYER_ID].includes(uid)) {
        return { userId: uid, status: APPLICATION_STATUS.APPROVED };
      }
      return null;
    });
    jest.spyOn(Case, 'findByPk').mockImplementation(async (id) => casesById[id] || null);
    jest.spyOn(CaseEntry, 'findAll').mockImplementation(async ({ where }) => entriesByCaseId[where?.caseId] || []);
    jest.spyOn(CaseEntry, 'create').mockImplementation(async () => {
      throw new Error('CaseEntry.create MUST NOT be called during AI summary!');
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    global.fetch = originalFetch;
    delete process.env.TEST_ENABLE_AI_RATE_LIMIT;
    delete process.env.AI_SUMMARY_RATE_LIMIT_MAX;
    delete process.env.LOG_AI_TELEMETRY;
  });

  it('allows owner lawyer, forwards ONLY that case entries (including private) with X-AI-Service-Secret, and never calls CaseEntry.create', async () => {
    let capturedHeaders = null;
    let capturedBody = null;

    global.fetch = jest.fn(async (_url, opts) => {
      capturedHeaders = opts.headers;
      capturedBody = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          summary: 'Arguments were heard and stay order was granted until 12-11-2026. Next date fixed for issues.',
          has_summary: true,
          method: 'baseline',
          model: 'legalhub-baseline-v1',
          latency_ms: 11
        })
      };
    });

    const res = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.available).toBe(true);
    expect(res.body.data.hasSummary).toBe(true);
    expect(res.body.data.summary).toContain('12-11-2026');
    expect(res.body.data.method).toBe('baseline');
    expect(res.body.data.model).toBe('legalhub-baseline-v1');
    expect(capturedHeaders['X-AI-Service-Secret']).toBeTruthy();
    expect(capturedBody.text).toContain('Interim Stay Granted');
    expect(capturedBody.text).toContain('Plaint Filed Under Section 9 CPC');
    expect(capturedBody.text).not.toContain('OTHER_CASE_SECRET_TITLE');
    expect(CaseEntry.create).not.toHaveBeenCalled();
  });

  it('allows assigned associate lawyer on the case', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        summary: 'Stay order granted until 12-11-2026.',
        has_summary: true,
        method: 'baseline',
        model: 'legalhub-baseline-v1',
        latency_ms: 9
      })
    }));

    const res = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${associateToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.hasSummary).toBe(true);
  });

  it('rejects another lawyer (403), client (403), admin (403), unauthenticated (401), and missing case (404)', async () => {
    const rOther = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${otherLawyerToken}`);
    expect(rOther.status).toBe(403);

    const rClient = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${clientToken}`);
    expect(rClient.status).toBe(403);

    const rAdmin = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rAdmin.status).toBe(403);

    const rNoAuth = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`);
    expect(rNoAuth.status).toBe(401);

    const rMissing = await request(app)
      .post(`/api/v1/cases/${MISSING_CASE_ID}/ai-summary`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(rMissing.status).toBe(404);
  });

  it('returns "no summary" with zero AI calls when case has no earlier entries', async () => {
    global.fetch = jest.fn();

    const res = await request(app)
      .post(`/api/v1/cases/${EMPTY_CASE_ID}/ai-summary`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.hasSummary).toBe(false);
    expect(res.body.data.summary).toBe('no summary');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('falls back gracefully on network error and AbortError timeout without crashing', async () => {
    global.fetch = jest.fn(async () => {
      throw new Error('ECONNREFUSED');
    });

    const rDown = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(rDown.status).toBe(200);
    expect(rDown.body.data.available).toBe(false);
    expect(rDown.body.data.reason).toBe('unavailable');

    global.fetch = jest.fn(async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    });

    const rTimeout = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(rTimeout.status).toBe(200);
    expect(rTimeout.body.data.available).toBe(false);
    expect(rTimeout.body.data.reason).toBe('timeout');
  });

  it('logs feedback metadata only (never case text) and enforces per-user rate limiting', async () => {
    process.env.LOG_AI_TELEMETRY = 'true';
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});

    const rFeedback = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary/feedback`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        action: 'edited',
        method: 'baseline',
        model: 'legalhub-baseline-v1',
        latencyMs: 35,
        summary: 'DO_NOT_LOG_THIS_TEXT'
      });

    expect(rFeedback.status).toBe(200);
    expect(rFeedback.body.data.action).toBe('edited');
    const logs = infoSpy.mock.calls.map((c) => String(c[0])).join('\n');
    expect(logs).toContain('"action":"edited"');
    expect(logs).not.toContain('DO_NOT_LOG_THIS_TEXT');

    process.env.TEST_ENABLE_AI_RATE_LIMIT = 'true';
    process.env.AI_SUMMARY_RATE_LIMIT_MAX = '2';

    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        summary: 'Stay order granted.',
        has_summary: true,
        method: 'baseline',
        model: 'legalhub-baseline-v1',
        latency_ms: 6
      })
    }));

    const r1 = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${ownerToken}`);
    const r2 = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${ownerToken}`);
    const r3 = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${ownerToken}`);
    const rAssoc = await request(app)
      .post(`/api/v1/cases/${CASE_A_ID}/ai-summary`)
      .set('Authorization', `Bearer ${associateToken}`);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(rAssoc.status).toBe(200);
  });
});

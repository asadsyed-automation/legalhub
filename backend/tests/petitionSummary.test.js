const request = require('supertest');
const app = require('../src/app');
const {
  User,
  LawyerApplication,
  Case,
  CaseEntry
} = require('../src/models');
const { generateToken } = require('../src/modules/auth/auth.service');
const { ROLES, APPLICATION_STATUS } = require('../src/constants');
const { TEST_EMAIL_SUFFIX } = require('./setup');

describe('Phase 4 AI Petition History Tracker Integration Tests', () => {
  let ownerLawyer;
  let assignedAssociate;
  let otherLawyer;
  let linkedClient;
  let adminUser;

  let ownerToken;
  let associateToken;
  let otherLawyerToken;
  let clientToken;
  let adminToken;

  let caseWithEntries;
  let otherCase;
  let emptyCase;
  let shortCase;

  const originalFetch = global.fetch;

  const uniqueSuffix = () => `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  beforeAll(async () => {
    const passwordHash = 'dummyhash';

    ownerLawyer = await User.create({
      name: 'Advocate Tariq Jamil',
      email: `tariq_ai_${uniqueSuffix()}${TEST_EMAIL_SUFFIX}`,
      passwordHash,
      role: ROLES.LAWYER,
      isActive: true,
      emailVerifiedAt: new Date()
    });
    await LawyerApplication.create({
      userId: ownerLawyer.id,
      barCouncil: 'Punjab Bar Council',
      enrolmentNo: `PB-AI-${uniqueSuffix()}`,
      courtLevel: 'High Court',
      city: 'Multan',
      practiceAreas: ['Civil', 'Family'],
      experienceYears: 11,
      chamberAddress: 'Chamber 7, District Courts Multan',
      status: APPLICATION_STATUS.APPROVED
    });
    ownerToken = generateToken(ownerLawyer);

    assignedAssociate = await User.create({
      name: 'Advocate Bilal Associate',
      email: `bilal_ai_${uniqueSuffix()}${TEST_EMAIL_SUFFIX}`,
      passwordHash,
      role: ROLES.LAWYER,
      isActive: true,
      emailVerifiedAt: new Date()
    });
    await LawyerApplication.create({
      userId: assignedAssociate.id,
      barCouncil: 'Punjab Bar Council',
      enrolmentNo: `PB-AI-${uniqueSuffix()}`,
      courtLevel: 'District Court',
      city: 'Multan',
      practiceAreas: ['Civil'],
      experienceYears: 4,
      chamberAddress: 'Chamber 7, District Courts Multan',
      status: APPLICATION_STATUS.APPROVED
    });
    associateToken = generateToken(assignedAssociate);

    otherLawyer = await User.create({
      name: 'Advocate Farhan Rival',
      email: `farhan_ai_${uniqueSuffix()}${TEST_EMAIL_SUFFIX}`,
      passwordHash,
      role: ROLES.LAWYER,
      isActive: true,
      emailVerifiedAt: new Date()
    });
    await LawyerApplication.create({
      userId: otherLawyer.id,
      barCouncil: 'Punjab Bar Council',
      enrolmentNo: `PB-AI-${uniqueSuffix()}`,
      courtLevel: 'High Court',
      city: 'Lahore',
      practiceAreas: ['Criminal'],
      experienceYears: 9,
      chamberAddress: 'Chamber 22, Lahore',
      status: APPLICATION_STATUS.APPROVED
    });
    otherLawyerToken = generateToken(otherLawyer);

    linkedClient = await User.create({
      name: 'Litigant Nadeem',
      email: `nadeem_ai_${uniqueSuffix()}${TEST_EMAIL_SUFFIX}`,
      passwordHash,
      role: ROLES.CLIENT,
      isActive: true,
      emailVerifiedAt: new Date()
    });
    clientToken = generateToken(linkedClient);

    adminUser = await User.create({
      name: 'Registrar Admin',
      email: `admin_ai_pt_${uniqueSuffix()}${TEST_EMAIL_SUFFIX}`,
      passwordHash,
      role: ROLES.ADMIN,
      isActive: true,
      emailVerifiedAt: new Date()
    });
    adminToken = generateToken(adminUser);

    caseWithEntries = await Case.create({
      lawyerId: ownerLawyer.id,
      assignedLawyerId: assignedAssociate.id,
      clientId: linkedClient.id,
      title: 'Zafar vs Rashid Land Partition Suit',
      practiceArea: 'Civil',
      court: 'Civil Court Multan',
      caseOrFirNumber: 'CS-219/2026',
      status: 'active',
      stage: 'arguments'
    });

    await CaseEntry.create({
      caseId: caseWithEntries.id,
      entryDate: '2026-10-10',
      entryType: 'petition',
      title: 'Plaint Filed Under Section 9 CPC',
      body: 'Suit for possession and partition filed. Notice issued to defendant.',
      visibility: 'shared'
    });

    await CaseEntry.create({
      caseId: caseWithEntries.id,
      entryDate: '2026-10-28',
      entryType: 'order',
      title: 'Interim Stay Granted and Adjourned',
      body: 'Arguments heard on stay application. Status quo order granted until 12-11-2026. Next date fixed for framing of issues on 12-11-2026.',
      visibility: 'private'
    });

    otherCase = await Case.create({
      lawyerId: otherLawyer.id,
      title: 'Secret Other Client Criminal Appeal',
      practiceArea: 'Criminal',
      court: 'Lahore High Court',
      caseOrFirNumber: 'CRA-999/2026',
      status: 'active',
      stage: 'hearing'
    });

    await CaseEntry.create({
      caseId: otherCase.id,
      entryDate: '2026-10-29',
      entryType: 'order',
      title: 'CONFIDENTIAL_OTHER_CASE_MARKER',
      body: 'Bail petition under Section 497 CrPC reserved for judgment in FIR 888/2026.',
      visibility: 'private'
    });

    emptyCase = await Case.create({
      lawyerId: ownerLawyer.id,
      title: 'Fresh Unstarted Matter',
      practiceArea: 'Family',
      court: 'Family Court Multan',
      status: 'prospect'
    });

    shortCase = await Case.create({
      lawyerId: ownerLawyer.id,
      title: 'Short Note Case',
      practiceArea: 'Civil',
      court: 'Civil Court Multan',
      status: 'active'
    });

    await CaseEntry.create({
      caseId: shortCase.id,
      entryDate: '2026-11-01',
      entryType: 'note',
      title: 'OK',
      body: 'Filed.',
      visibility: 'private'
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    delete process.env.TEST_ENABLE_AI_RATE_LIMIT;
    delete process.env.AI_SUMMARY_RATE_LIMIT_MAX;
    delete process.env.LOG_AI_TELEMETRY;
  });

  describe('1. Authorization & Role Boundaries', () => {
    it('allows owning lawyer and sends only that case entries with shared-secret header', async () => {
      let capturedUrl = null;
      let capturedOptions = null;

      global.fetch = jest.fn(async (url, options) => {
        capturedUrl = url;
        capturedOptions = options;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            summary: 'Arguments were heard on stay application and status quo was granted. Next date fixed for framing of issues on 12-11-2026.',
            has_summary: true,
            method: 'baseline',
            model: 'legalhub-baseline-v1',
            latency_ms: 14
          })
        };
      });

      const res = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.available).toBe(true);
      expect(res.body.data.hasSummary).toBe(true);
      expect(res.body.data.summary).toContain('12-11-2026');
      expect(res.body.data.method).toBe('baseline');
      expect(res.body.data.model).toBe('legalhub-baseline-v1');

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(capturedUrl).toContain('/api/v1/ai/petition-summary');
      expect(capturedOptions.headers['X-AI-Service-Secret']).toBeTruthy();

      const forwardedBody = JSON.parse(capturedOptions.body);
      expect(forwardedBody.text).toContain('Plaint Filed Under Section 9 CPC');
      expect(forwardedBody.text).toContain('Interim Stay Granted and Adjourned');
      expect(forwardedBody.text).not.toContain('CONFIDENTIAL_OTHER_CASE_MARKER');
      expect(forwardedBody.text).not.toContain('FIR 888/2026');
    });

    it('allows assigned associate lawyer to request petition summary', async () => {
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          summary: 'Status quo order granted until 12-11-2026.',
          has_summary: true,
          method: 'baseline',
          model: 'legalhub-baseline-v1',
          latency_ms: 9
        })
      }));

      const res = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${associateToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.hasSummary).toBe(true);
    });

    it('rejects another unrelated lawyer with 403 Forbidden', async () => {
      const res = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${otherLawyerToken}`);

      expect(res.status).toBe(403);
    });

    it('rejects linked client with 403 Forbidden (clients never see AI summary)', async () => {
      const res = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${clientToken}`);

      expect(res.status).toBe(403);
    });

    it('rejects admin with 403 Forbidden', async () => {
      const res = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(403);
    });

    it('rejects unauthenticated request with 401 Unauthorized', async () => {
      const res = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`);

      expect(res.status).toBe(401);
    });

    it('returns 404 Not Found for non-existent case UUID', async () => {
      const res = await request(app)
        .post('/api/v1/cases/00000000-0000-4000-8000-000000000000/ai-summary')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(404);
    });
  });

  describe('2. Empty / Short Input & Non-Persistence', () => {
    it('returns "no summary" with zero AI calls when case has no earlier entries', async () => {
      global.fetch = jest.fn();

      const res = await request(app)
        .post(`/api/v1/cases/${emptyCase.id}/ai-summary`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.hasSummary).toBe(false);
      expect(res.body.data.summary).toBe('no summary');
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('returns "no summary" with zero AI calls when entries are too short', async () => {
      global.fetch = jest.fn();

      const res = await request(app)
        .post(`/api/v1/cases/${shortCase.id}/ai-summary`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.hasSummary).toBe(false);
      expect(res.body.data.summary).toBe('no summary');
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('never persists AI summary into case_entries', async () => {
      const beforeCount = await CaseEntry.count({ where: { caseId: caseWithEntries.id } });

      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          summary: 'EPHEMERAL_AI_SUMMARY_TEXT_DO_NOT_STORE',
          has_summary: true,
          method: 'baseline',
          model: 'legalhub-baseline-v1',
          latency_ms: 8
        })
      }));

      const res = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      const afterCount = await CaseEntry.count({ where: { caseId: caseWithEntries.id } });
      expect(afterCount).toBe(beforeCount);

      const savedWithSummary = await CaseEntry.findOne({
        where: { caseId: caseWithEntries.id, body: 'EPHEMERAL_AI_SUMMARY_TEXT_DO_NOT_STORE' }
      });
      expect(savedWithSummary).toBeNull();
    });
  });

  describe('3. Timeout & AI Service Down Fallback', () => {
    it('gracefully reports unavailable when AI service rejects or is offline', async () => {
      global.fetch = jest.fn(async () => {
        throw new Error('ECONNREFUSED');
      });

      const res = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.available).toBe(false);
      expect(res.body.data.hasSummary).toBe(false);
      expect(res.body.data.summary).toBeNull();
      expect(res.body.data.reason).toBe('unavailable');
    });

    it('gracefully reports timeout when AI request aborts after timeout', async () => {
      global.fetch = jest.fn(async () => {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        throw err;
      });

      const res = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.available).toBe(false);
      expect(res.body.data.reason).toBe('timeout');
    });
  });

  describe('4. Metadata Feedback Logging & Rate Limiting', () => {
    it('logs metadata only (edited/copied/ignored, model, latencyMs) without any text', async () => {
      process.env.LOG_AI_TELEMETRY = 'true';
      const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});

      const res = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary/feedback`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          action: 'edited',
          method: 'baseline',
          model: 'legalhub-baseline-v1',
          latencyMs: 42,
          summary: 'PRIVATE_TEXT_SHOULD_BE_STRIPPED'
        });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        recorded: true,
        action: 'edited',
        method: 'baseline',
        model: 'legalhub-baseline-v1',
        latencyMs: 42
      });

      const loggedStrings = infoSpy.mock.calls.map((c) => String(c[0]));
      const joinedLogs = loggedStrings.join('\n');
      expect(joinedLogs).toContain('"event":"ai_summary_feedback"');
      expect(joinedLogs).toContain('"action":"edited"');
      expect(joinedLogs).toContain('"model":"legalhub-baseline-v1"');
      expect(joinedLogs).not.toContain('PRIVATE_TEXT_SHOULD_BE_STRIPPED');

      infoSpy.mockRestore();
    });

    it('enforces per-user rate limiting on AI summary endpoint', async () => {
      process.env.TEST_ENABLE_AI_RATE_LIMIT = 'true';
      process.env.AI_SUMMARY_RATE_LIMIT_MAX = '2';

      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          summary: 'Status quo granted.',
          has_summary: true,
          method: 'baseline',
          model: 'legalhub-baseline-v1',
          latency_ms: 5
        })
      }));

      const r1 = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${ownerToken}`);
      const r2 = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${ownerToken}`);
      const r3 = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      expect(r3.status).toBe(429);
      expect(r3.body.error).toContain('Too many AI summary requests');

      // Different user (assignedAssociate) is not blocked by ownerLawyer's quota
      const rOtherUser = await request(app)
        .post(`/api/v1/cases/${caseWithEntries.id}/ai-summary`)
        .set('Authorization', `Bearer ${associateToken}`);
      expect(rOtherUser.status).toBe(200);
    });
  });
});

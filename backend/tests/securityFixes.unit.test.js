const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('../src/config/env');
const app = require('../src/app');
const { User, LawyerApplication, Case, CaseEntry, Document, FeeAgreement, FeePayment, Hearing, CaseStatusEvent } = require('../src/models');
const { ROLES, APPLICATION_STATUS } = require('../src/constants');
const { assertCaseReadAccess, assertCaseWriteAccess } = require('../src/modules/case/caseAccess');

describe('Security Fixes 1-4: Case RBAC, Law Firm Isolation, Deleted User, Trust Proxy', () => {
  const OWNER_ID = '11111111-1111-4111-8111-111111111111';
  const FIRM_OWNER_ID = '22222222-2222-4222-8222-222222222222';
  const RIVAL_FIRM_ID = '33333333-3333-4333-8333-333333333333';
  const ASSOC_ID = '44444444-4444-4444-8444-444444444444';
  const CLIENT_ID = '55555555-5555-4555-8555-555555555555';
  const DELETED_ID = '66666666-6666-4666-8666-666666666666';
  const CASE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  const sign = (id, role) => jwt.sign({ id, role }, config.jwtSecret, { expiresIn: '1h' });

  const usersById = {
    [OWNER_ID]: { id: OWNER_ID, role: ROLES.LAWYER, isActive: true },
    [FIRM_OWNER_ID]: { id: FIRM_OWNER_ID, role: ROLES.LAW_FIRM, isActive: true },
    [RIVAL_FIRM_ID]: { id: RIVAL_FIRM_ID, role: ROLES.LAW_FIRM, isActive: true },
    [ASSOC_ID]: { id: ASSOC_ID, role: ROLES.LAWYER, isActive: true },
    [CLIENT_ID]: { id: CLIENT_ID, role: ROLES.CLIENT, isActive: true }
  };

  const firmCase = { id: CASE_ID, lawyerId: FIRM_OWNER_ID, assignedLawyerId: ASSOC_ID, clientId: CLIENT_ID };

  beforeEach(() => {
    jest.spyOn(User, 'findByPk').mockImplementation(async (id) => usersById[id] || null);
    jest.spyOn(LawyerApplication, 'findOne').mockImplementation(async ({ where }) => ({
      userId: where?.userId,
      status: APPLICATION_STATUS.APPROVED
    }));
    jest.spyOn(Case, 'findByPk').mockResolvedValue(firmCase);
    jest.spyOn(CaseEntry, 'findAndCountAll').mockResolvedValue({ count: 0, rows: [] });
    jest.spyOn(CaseEntry, 'findAll').mockResolvedValue([]);
    jest.spyOn(Document, 'findAll').mockResolvedValue([]);
    jest.spyOn(Hearing, 'findAndCountAll').mockResolvedValue({ count: 0, rows: [] });
    jest.spyOn(Hearing, 'findAll').mockResolvedValue([]);
    jest.spyOn(FeeAgreement, 'findOne').mockResolvedValue(null);
    jest.spyOn(FeePayment, 'findAll').mockResolvedValue([]);
    jest.spyOn(CaseStatusEvent, 'findAll').mockResolvedValue([]);
  });

  afterEach(() => jest.restoreAllMocks());

  it('Fix #3: sets trust proxy to 1 on Express app', () => {
    expect(app.get('trust proxy')).toBe(1);
  });

  it('Fix #4: rejects JWT of deleted user with 401', async () => {
    const res = await request(app)
      .get(`/api/v1/cases/${CASE_ID}/entries`)
      .set('Authorization', `Bearer ${sign(DELETED_ID, ROLES.LAWYER)}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toContain('no longer exists');
  });

  it('Fix #1: blocks rival LAW_FIRM from reading another chamber case sub-resources (403)', async () => {
    const token = sign(RIVAL_FIRM_ID, ROLES.LAW_FIRM);
    const paths = [
      `/api/v1/cases/${CASE_ID}/entries`,
      `/api/v1/cases/${CASE_ID}/documents`,
      `/api/v1/cases/${CASE_ID}/fees`,
      `/api/v1/cases/${CASE_ID}/hearings`,
      `/api/v1/cases/${CASE_ID}/timeline`
    ];
    for (const p of paths) {
      const res = await request(app).get(p).set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(403);
    }
  });

  it('Fix #2: allows owning LAW_FIRM and delegated associate (assignedLawyerId) to read sub-resources', async () => {
    for (const [uid, role] of [
      [FIRM_OWNER_ID, ROLES.LAW_FIRM],
      [ASSOC_ID, ROLES.LAWYER]
    ]) {
      const token = sign(uid, role);
      const rEntries = await request(app).get(`/api/v1/cases/${CASE_ID}/entries`).set('Authorization', `Bearer ${token}`);
      const rDocs = await request(app).get(`/api/v1/cases/${CASE_ID}/documents`).set('Authorization', `Bearer ${token}`);
      const rFees = await request(app).get(`/api/v1/cases/${CASE_ID}/fees`).set('Authorization', `Bearer ${token}`);
      const rHearings = await request(app).get(`/api/v1/cases/${CASE_ID}/hearings`).set('Authorization', `Bearer ${token}`);
      const rTimeline = await request(app).get(`/api/v1/cases/${CASE_ID}/timeline`).set('Authorization', `Bearer ${token}`);

      expect(rEntries.status).toBe(200);
      expect(rDocs.status).toBe(200);
      expect(rFees.status).toBe(200);
      expect(rHearings.status).toBe(200);
      expect(rTimeline.status).toBe(200);
    }
  });

  it('assertCaseReadAccess and assertCaseWriteAccess enforce fail-closed RBAC', () => {
    expect(() => assertCaseReadAccess(firmCase, { id: RIVAL_FIRM_ID, role: ROLES.LAW_FIRM })).toThrow();
    expect(() => assertCaseReadAccess(firmCase, { id: 'x', role: 'unknown_role' })).toThrow();
    expect(() => assertCaseWriteAccess(firmCase, { id: CLIENT_ID, role: ROLES.CLIENT })).toThrow();
    expect(() => assertCaseWriteAccess(firmCase, { id: FIRM_OWNER_ID, role: ROLES.LAW_FIRM })).not.toThrow();
    expect(() => assertCaseWriteAccess(firmCase, { id: ASSOC_ID, role: ROLES.LAWYER })).not.toThrow();
  });
});

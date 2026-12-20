const { ROLES } = require('../../constants');
const AppError = require('../../utils/AppError');

/**
 * Returns true if the user role is an advocate or managing law firm.
 *
 * @param {object} user
 * @returns {boolean}
 */
const isPractitioner = (user) =>
  Boolean(user && (user.role === ROLES.LAWYER || user.role === ROLES.LAW_FIRM));

/**
 * Returns true if the user owns the case (managing lawyer/firm) or is the delegated associate.
 *
 * @param {object} caseRecord
 * @param {object} user
 * @returns {boolean}
 */
const canPractitionerAccessCase = (caseRecord, user) =>
  Boolean(
    caseRecord &&
      user &&
      (caseRecord.lawyerId === user.id || caseRecord.assignedLawyerId === user.id)
  );

/**
 * Ensures only the owning lawyer/firm or assigned associate can mutate a case resource.
 * Clients, admins, and unrelated lawyers are rejected with 403 Forbidden.
 *
 * @param {object} caseRecord
 * @param {object} user
 * @param {string} [message]
 */
const assertCaseWriteAccess = (
  caseRecord,
  user,
  message = 'Forbidden: You can only modify records in your own or assigned case files'
) => {
  if (!isPractitioner(user)) {
    throw new AppError('Forbidden: Only approved advocates or law firms can perform this action', 403);
  }
  if (!canPractitionerAccessCase(caseRecord, user)) {
    throw new AppError(message, 403);
  }
};

/**
 * Ensures strict RBAC for reading case sub-resources (entries, documents, fees, hearings, timeline).
 * - Admin: always 403 Forbidden (confidential privilege)
 * - Lawyer / Law Firm: allowed ONLY if lawyerId === user.id OR assignedLawyerId === user.id
 * - Client: allowed ONLY if clientId === user.id
 * - Any other/unknown role: 403 Forbidden (fail-closed)
 *
 * @param {object} caseRecord
 * @param {object} user
 * @param {string} [resourceLabel='case records']
 */
const assertCaseReadAccess = (caseRecord, user, resourceLabel = 'case records') => {
  if (!user || user.role === ROLES.ADMIN) {
    throw new AppError(`Forbidden: Administrators have no access to confidential ${resourceLabel}`, 403);
  }

  if (isPractitioner(user)) {
    if (!canPractitionerAccessCase(caseRecord, user)) {
      throw new AppError(
        `Forbidden: You cannot access ${resourceLabel} for a case belonging to another chamber`,
        403
      );
    }
    return;
  }

  if (user.role === ROLES.CLIENT) {
    if (caseRecord.clientId !== user.id) {
      throw new AppError(
        `Forbidden: You cannot access ${resourceLabel} for a case not linked to your account`,
        403
      );
    }
    return;
  }

  throw new AppError(`Forbidden: Unauthorized role for accessing ${resourceLabel}`, 403);
};

module.exports = {
  isPractitioner,
  canPractitionerAccessCase,
  assertCaseWriteAccess,
  assertCaseReadAccess
};

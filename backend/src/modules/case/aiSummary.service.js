const { Case, CaseEntry } = require('../../models');
const { ROLES } = require('../../constants');
const AppError = require('../../utils/AppError');
const aiService = require('../../services/ai.service');

const MIN_ENTRY_TEXT_CHARS = 30;
const MIN_ENTRY_WORDS = 5;
const MAX_ENTRIES_CONTEXT = 10;
const MAX_CONTEXT_CHARS = 12000;

/**
 * Emits metadata-only telemetry for academic evaluation (AIR-07 / AIR-09).
 * Strictly excludes all case text, client names, or generated summary text.
 *
 * @param {object} meta
 */
const logSummaryMetadata = (meta) => {
  const safePayload = {
    type: 'ai_petition_tracker_telemetry',
    timestamp: new Date().toISOString(),
    event: meta.event,
    caseId: meta.caseId,
    userId: meta.userId,
    action: meta.action || null,
    available: typeof meta.available === 'boolean' ? meta.available : null,
    hasSummary: typeof meta.hasSummary === 'boolean' ? meta.hasSummary : null,
    method: meta.method || 'none',
    model: meta.model || 'none',
    latencyMs: Number(meta.latencyMs) || 0,
    entryCount: typeof meta.entryCount === 'number' ? meta.entryCount : null,
    reason: meta.reason || null
  };

  if (process.env.NODE_ENV !== 'test' || process.env.LOG_AI_TELEMETRY === 'true') {
    console.info(JSON.stringify(safePayload));
  }
};

/**
 * Enforces strict lawyer/chamber access to a case for AI Petition History Tracker.
 * Clients and administrators are always denied (403 Forbidden).
 *
 * @param {string} caseId
 * @param {object} user
 * @returns {Promise<object>}
 */
const assertLawyerCaseAccess = async (caseId, user) => {
  if (!user || (user.role !== ROLES.LAWYER && user.role !== ROLES.LAW_FIRM)) {
    throw new AppError(
      'Forbidden: Only the assigned advocate or managing chamber can access petition history summaries',
      403
    );
  }

  const caseRecord = await Case.findByPk(caseId);
  if (!caseRecord) {
    throw new AppError('Case file not found', 404);
  }

  const isOwner = caseRecord.lawyerId === user.id;
  const isAssigned = caseRecord.assignedLawyerId === user.id;
  if (!isOwner && !isAssigned) {
    throw new AppError(
      'Forbidden: You do not have permission to access this case file',
      403
    );
  }

  return caseRecord;
};

/**
 * Formats case diary entries (private + shared of THAT case only) in chronological order
 * so the latest court activity appears at the end.
 *
 * @param {Array<object>} descEntries
 * @returns {{ formattedText: string, rawTextLength: number, wordCount: number }}
 */
const formatEntriesForSummarizer = (descEntries) => {
  const chronological = [...descEntries].reverse();
  const blocks = [];
  let rawTextChars = 0;
  let totalWords = 0;

  for (const entry of chronological) {
    const title = (entry.title || '').trim();
    const body = (entry.body || '').trim();
    const rawCombined = `${title} ${body}`.trim();
    if (!rawCombined) continue;

    rawTextChars += rawCombined.length;
    totalWords += rawCombined.split(/\s+/).filter(Boolean).length;

    const dateLabel = entry.entryDate || 'Undated';
    const typeLabel = entry.entryType ? entry.entryType.toUpperCase() : 'NOTE';
    blocks.push(`[${dateLabel} | ${typeLabel}] ${title}. ${body}`.trim());
  }

  let formattedText = blocks.join('\n\n');
  if (formattedText.length > MAX_CONTEXT_CHARS) {
    formattedText = formattedText.slice(formattedText.length - MAX_CONTEXT_CHARS);
  }

  return {
    formattedText,
    rawTextLength: rawTextChars,
    wordCount: totalWords
  };
};

/**
 * Generates an ephemeral 2-3 sentence summary of earlier diary entries for a case.
 * Never persists the summary to the database or logs entry/summary text.
 *
 * @param {string} caseId
 * @param {object} user
 * @returns {Promise<object>}
 */
const getPetitionSummary = async (caseId, user) => {
  await assertLawyerCaseAccess(caseId, user);

  // Strict case boundary: query ONLY entries belonging to this caseId (private + shared allowed for lawyer)
  const entries = await CaseEntry.findAll({
    where: { caseId },
    order: [
      ['entryDate', 'DESC'],
      ['createdAt', 'DESC']
    ],
    limit: MAX_ENTRIES_CONTEXT,
    attributes: ['id', 'caseId', 'entryDate', 'entryType', 'title', 'body', 'visibility', 'createdAt']
  });

  const { formattedText, rawTextLength, wordCount } = formatEntriesForSummarizer(entries);

  if (entries.length === 0 || rawTextLength < MIN_ENTRY_TEXT_CHARS || wordCount < MIN_ENTRY_WORDS) {
    const emptyResult = {
      available: true,
      hasSummary: false,
      summary: 'no summary',
      method: 'none',
      model: 'none',
      latencyMs: 0,
      entryCount: entries.length,
      reason: 'insufficient_entries',
      disclaimer: 'AI generated, please verify. Informational, not legal advice.'
    };

    logSummaryMetadata({
      event: 'ai_summary_skipped',
      caseId,
      userId: user.id,
      ...emptyResult
    });

    return emptyResult;
  }

  const aiResult = await aiService.summarizePetitionHistory({
    text: formattedText,
    maxSentences: 3
  });

  const responsePayload = {
    available: aiResult.available,
    hasSummary: aiResult.hasSummary,
    summary: aiResult.summary,
    method: aiResult.method,
    model: aiResult.model,
    latencyMs: aiResult.latencyMs,
    entryCount: entries.length,
    reason: aiResult.reason || null,
    disclaimer: 'AI generated, please verify. Informational, not legal advice.'
  };

  logSummaryMetadata({
    event: aiResult.available ? 'ai_summary_generated' : 'ai_summary_unavailable',
    caseId,
    userId: user.id,
    ...responsePayload
  });

  return responsePayload;
};

/**
 * Records metadata-only feedback when the lawyer edits, copies, or ignores the AI summary.
 *
 * @param {string} caseId
 * @param {object} user
 * @param {{ action: string, method: string, model: string, latencyMs: number }} metadata
 * @returns {Promise<object>}
 */
const logSummaryFeedback = async (caseId, user, metadata) => {
  await assertLawyerCaseAccess(caseId, user);

  logSummaryMetadata({
    event: 'ai_summary_feedback',
    caseId,
    userId: user.id,
    action: metadata.action,
    method: metadata.method,
    model: metadata.model,
    latencyMs: metadata.latencyMs
  });

  return {
    recorded: true,
    action: metadata.action,
    method: metadata.method,
    model: metadata.model,
    latencyMs: metadata.latencyMs
  };
};

module.exports = {
  getPetitionSummary,
  logSummaryFeedback,
  logSummaryMetadata,
  assertLawyerCaseAccess
};

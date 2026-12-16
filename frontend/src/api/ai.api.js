import apiClient from './client';

/**
 * AI Petition History Tracker Client
 * Routes all requests through the authenticated LegalHub Express backend
 * (never directly to the private Python FastAPI AI microservice).
 */

const FRONTEND_AI_TIMEOUT_MS = 11000;

export const aiApi = {
  /**
   * Fetches an ephemeral 2-3 sentence summary of earlier diary entries for a case.
   *
   * @param {string} caseId - Case UUID
   * @returns {Promise<{ available: boolean, hasSummary: boolean, summary?: string|null, method?: string, model?: string, latencyMs?: number, reason?: string }>}
   */
  getPetitionSummary: async (caseId) => {
    if (!caseId) {
      return { available: false, hasSummary: false, reason: 'missing_case_id' };
    }

    try {
      const res = await apiClient.post(
        `/cases/${caseId}/ai-summary`,
        {},
        { timeout: FRONTEND_AI_TIMEOUT_MS }
      );
      const data = res?.data || {};

      if (data.available === false) {
        return {
          available: false,
          hasSummary: false,
          summary: null,
          method: data.method || 'none',
          model: data.model || 'none',
          latencyMs: data.latencyMs || 0,
          reason: data.reason || 'unavailable',
        };
      }

      if (!data.hasSummary || !data.summary || data.summary === 'no summary') {
        return {
          available: true,
          hasSummary: false,
          summary: null,
          method: data.method || 'none',
          model: data.model || 'none',
          latencyMs: data.latencyMs || 0,
          reason: data.reason || 'no_summary',
        };
      }

      return {
        available: true,
        hasSummary: true,
        summary: data.summary,
        method: data.method || 'baseline',
        model: data.model || 'legalhub-baseline-v1',
        latencyMs: data.latencyMs || 0,
      };
    } catch (err) {
      return {
        available: false,
        hasSummary: false,
        summary: null,
        method: 'none',
        model: 'none',
        latencyMs: 0,
        reason: err?.message || 'unavailable',
      };
    }
  },

  /**
   * Records metadata-only feedback (edited, copied, ignored) without sending case text.
   *
   * @param {string} caseId
   * @param {{ action: 'edited' | 'copied' | 'ignored', method?: string, model?: string, latencyMs?: number }} metadata
   */
  logPetitionSummaryFeedback: async (caseId, metadata) => {
    if (!caseId || !metadata?.action) return;
    try {
      await apiClient.post(`/cases/${caseId}/ai-summary/feedback`, {
        action: metadata.action,
        method: metadata.method || 'unknown',
        model: metadata.model || 'unknown',
        latencyMs: Number(metadata.latencyMs) || 0,
      });
    } catch {
      // Telemetry failures must never disrupt advocate diary workflow
    }
  },
};

export default aiApi;

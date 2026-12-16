const aiSummaryService = require('./aiSummary.service');

/**
 * Controller for requesting an ephemeral AI Petition History summary for a case.
 * POST /api/v1/cases/:id/ai-summary
 */
const getPetitionSummary = async (req, res, next) => {
  try {
    const result = await aiSummaryService.getPetitionSummary(req.params.id, req.user);
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller for recording metadata-only lawyer interaction (edited, copied, ignored).
 * POST /api/v1/cases/:id/ai-summary/feedback
 */
const logSummaryFeedback = async (req, res, next) => {
  try {
    const result = await aiSummaryService.logSummaryFeedback(req.params.id, req.user, req.body);
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPetitionSummary,
  logSummaryFeedback
};

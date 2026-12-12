import {
  FEEDBACK_FALLBACK,
  parseFeedbackCheckResponse,
  parseImprovementActionsResponse
} from '../utils/aiParser.js';
import {
  validateHrQuestion,
  validateManagerRole,
  validateReviewInput
} from '../utils/validation.js';

export const AI_TIMEOUT_MS = 15000;
const SUMMARY_CACHE_PREFIX = 'crystal_pulse_ai_summary_';

async function postAiTask(task, payload, { fetchImpl = fetch, timeoutMs = AI_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl('/api/ai', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ task, payload }),
      signal: controller.signal
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error || `AI request failed (${response.status}).`);
    }

    return data?.content ?? '';
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('AI request timed out after 15 seconds. Please try again.');
    }
    throw new Error(err?.message || 'Unable to reach AI assistant right now.');
  } finally {
    clearTimeout(timerId);
  }
}

/**
 * Manager: Feedback quality check.
 * Validates inputs before calling AI. Strips code fences, retries once if invalid JSON,
 * and falls back to a safe message if still unparseable.
 */
export async function checkFeedbackQuality(reviewInput, currentUser, options = {}) {
  const validation = validateReviewInput(reviewInput, currentUser);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0] || 'Complete all fields before running AI check.';
    const err = new Error(firstError);
    err.validationErrors = validation.errors;
    throw err;
  }

  const sanitized = validation.sanitized;

  const firstRaw = await postAiTask('feedback_check', sanitized, options);
  const firstParsed = parseFeedbackCheckResponse(firstRaw);
  if (firstParsed.ok) {
    return firstParsed.data;
  }

  // Retry once on invalid JSON
  const retryRaw = await postAiTask(
    'feedback_check',
    { ...sanitized, retryHint: 'Return strictly valid JSON only.' },
    options
  );
  const retryParsed = parseFeedbackCheckResponse(retryRaw);
  if (retryParsed.ok) {
    return retryParsed.data;
  }

  return { ...FEEDBACK_FALLBACK };
}

/**
 * Employee: Trend summary over last 3 reviews, cached per employee + latest review key.
 */
export function buildSummaryCacheKey(employeeId, latestReviews) {
  if (!latestReviews || latestReviews.length === 0) {
    return `${SUMMARY_CACHE_PREFIX}${employeeId}_none`;
  }
  const latest = latestReviews[0];
  const signature = `${latest.id || latest.month}_${latest.month}_${latest.created_at || ''}_${latest.output_quality}_${latest.attendance}_${latest.teamwork}`;
  return `${SUMMARY_CACHE_PREFIX}${employeeId}_${signature}`;
}

export function getCachedTrendSummary(employeeId, latestReviews) {
  try {
    const key = buildSummaryCacheKey(employeeId, latestReviews);
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function setCachedTrendSummary(employeeId, latestReviews, summary) {
  try {
    const key = buildSummaryCacheKey(employeeId, latestReviews);
    sessionStorage.setItem(key, summary);
  } catch {
    // ignore storage quota errors
  }
}

export async function summarizeEmployeeTrend(employeeId, reviews, options = {}) {
  const lastThree = (reviews || []).slice(0, 3);
  if (lastThree.length === 0) {
    throw new Error('At least one review is needed to generate a trend summary.');
  }

  const cached = getCachedTrendSummary(employeeId, lastThree);
  if (cached) {
    return { summary: cached, cached: true };
  }

  const content = await postAiTask(
    'trend_summary',
    {
      employee_id: employeeId,
      reviews: lastThree.map((r) => ({
        month: r.month,
        output_quality: r.output_quality,
        attendance: r.attendance,
        teamwork: r.teamwork,
        comment: r.comment
      }))
    },
    options
  );

  const summary = typeof content === 'string' ? content.trim() : '';
  if (!summary) {
    throw new Error('AI returned an empty summary. Please retry.');
  }

  setCachedTrendSummary(employeeId, lastThree, summary);
  return { summary, cached: false };
}

/**
 * Manager: Suggest 3 concrete improvement actions for reviews with average <= 2.5.
 */
export async function suggestImprovementActions(review, employeeName, currentUser, options = {}) {
  const roleCheck = validateManagerRole(currentUser);
  if (!roleCheck.valid) {
    throw new Error(roleCheck.error);
  }

  const payload = {
    employee_name: employeeName,
    month: review.month,
    output_quality: review.output_quality,
    attendance: review.attendance,
    teamwork: review.teamwork,
    comment: review.comment
  };

  const firstRaw = await postAiTask('improvement_actions', payload, options);
  const firstParsed = parseImprovementActionsResponse(firstRaw);
  if (firstParsed.ok) {
    return firstParsed.actions;
  }

  const retryRaw = await postAiTask('improvement_actions', payload, options);
  const retryParsed = parseImprovementActionsResponse(retryRaw);
  if (retryParsed.ok) {
    return retryParsed.actions;
  }

  return [
    'Schedule a 1:1 check-in this week to align on concrete expectations for next month.',
    'Break upcoming deliverables into weekly milestones with mid-week progress updates.',
    'Identify one blocker or skill gap and pair with a peer mentor for targeted support.'
  ];
}

/**
 * Manager: HR assistant box. Computes facts in code first and sends only facts + question to AI.
 */
export async function askHrAssistant(rawQuestion, facts, currentUser, options = {}) {
  const roleCheck = validateManagerRole(currentUser);
  if (!roleCheck.valid) {
    throw new Error(roleCheck.error);
  }

  const questionCheck = validateHrQuestion(rawQuestion);
  if (!questionCheck.valid) {
    throw new Error(questionCheck.error);
  }

  const content = await postAiTask(
    'hr_assistant',
    {
      question: questionCheck.value,
      facts
    },
    options
  );

  const answer = typeof content === 'string' ? content.trim() : '';
  if (!answer) {
    throw new Error('AI returned an empty answer. Please retry.');
  }

  return answer;
}

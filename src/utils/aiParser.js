export const FEEDBACK_FALLBACK = {
  consistent: null,
  issue: 'AI response could not be parsed cleanly.',
  suggestion: 'Please review your scores and comment manually to confirm tone and clarity match.',
  improved_comment: '',
  fallback: true
};

/**
 * Strips markdown code fences (```json ... ``` or ``` ... ```) from raw AI text.
 */
export function stripCodeFences(rawText) {
  if (typeof rawText !== 'string') {
    return '';
  }
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch && typeof fenceMatch[1] === 'string') {
    return fenceMatch[1].trim();
  }
  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Parses AI JSON output for the feedback quality check task.
 * Handles plain JSON, JSON wrapped in markdown code fences, malformed text, and empty input.
 */
export function parseFeedbackCheckResponse(rawInput) {
  if (rawInput == null) {
    return { ok: false, data: { ...FEEDBACK_FALLBACK } };
  }

  let candidate = rawInput;
  if (typeof rawInput === 'string') {
    const cleaned = stripCodeFences(rawInput);
    if (!cleaned) {
      return { ok: false, data: { ...FEEDBACK_FALLBACK } };
    }
    try {
      candidate = JSON.parse(cleaned);
    } catch {
      // Try extracting the first JSON object block if there is surrounding prose
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        try {
          candidate = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        } catch {
          return { ok: false, data: { ...FEEDBACK_FALLBACK } };
        }
      } else {
        return { ok: false, data: { ...FEEDBACK_FALLBACK } };
      }
    }
  }

  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, data: { ...FEEDBACK_FALLBACK } };
  }

  if (typeof candidate.consistent !== 'boolean') {
    return { ok: false, data: { ...FEEDBACK_FALLBACK } };
  }

  return {
    ok: true,
    data: {
      consistent: candidate.consistent,
      issue: typeof candidate.issue === 'string' ? candidate.issue.trim() : '',
      suggestion: typeof candidate.suggestion === 'string' ? candidate.suggestion.trim() : '',
      improved_comment:
        typeof candidate.improved_comment === 'string' ? candidate.improved_comment.trim() : '',
      fallback: false
    }
  };
}

/**
 * Parses AI JSON output for improvement actions ({ actions: string[] }).
 */
export function parseImprovementActionsResponse(rawInput) {
  if (rawInput == null) {
    return { ok: false, actions: [] };
  }

  let candidate = rawInput;
  if (typeof rawInput === 'string') {
    const cleaned = stripCodeFences(rawInput);
    if (!cleaned) {
      return { ok: false, actions: [] };
    }
    try {
      candidate = JSON.parse(cleaned);
    } catch {
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        try {
          candidate = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        } catch {
          return { ok: false, actions: [] };
        }
      } else {
        return { ok: false, actions: [] };
      }
    }
  }

  if (!candidate || typeof candidate !== 'object') {
    return { ok: false, actions: [] };
  }

  const rawActions = Array.isArray(candidate) ? candidate : candidate.actions;
  if (!Array.isArray(rawActions)) {
    return { ok: false, actions: [] };
  }

  const actions = rawActions
    .filter((item) => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, 3);

  if (actions.length === 0) {
    return { ok: false, actions: [] };
  }

  return { ok: true, actions };
}

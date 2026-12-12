import { describe, expect, it } from 'vitest';
import {
  FEEDBACK_FALLBACK,
  parseFeedbackCheckResponse,
  parseImprovementActionsResponse,
  stripCodeFences
} from '../utils/aiParser.js';

describe('AI JSON parser (Test 7)', () => {
  it('parses valid plain JSON', () => {
    const raw = JSON.stringify({
      consistent: false,
      issue: 'Scores are all 5 but the comment highlights missed deadlines.',
      suggestion: 'Align numeric ratings with the documented misses.',
      improved_comment: 'Delivered core tasks well, though deadline communication needs attention.'
    });

    const parsed = parseFeedbackCheckResponse(raw);
    expect(parsed.ok).toBe(true);
    expect(parsed.data).toEqual({
      consistent: false,
      issue: 'Scores are all 5 but the comment highlights missed deadlines.',
      suggestion: 'Align numeric ratings with the documented misses.',
      improved_comment: 'Delivered core tasks well, though deadline communication needs attention.',
      fallback: false
    });
  });

  it('strips markdown code fences and parses wrapped JSON', () => {
    const fenced = [
      '```json',
      '{',
      '  "consistent": true,',
      '  "issue": "",',
      '  "suggestion": "Good specificity and aligned tone.",',
      '  "improved_comment": ""',
      '}',
      '```'
    ].join('\n');

    expect(stripCodeFences(fenced).startsWith('{')).toBe(true);
    const parsed = parseFeedbackCheckResponse(fenced);
    expect(parsed.ok).toBe(true);
    expect(parsed.data.consistent).toBe(true);
    expect(parsed.data.suggestion).toBe('Good specificity and aligned tone.');
  });

  it('falls back safely on malformed text', () => {
    const malformed = 'Sorry, I cannot format that as JSON right now {broken: true';
    const parsed = parseFeedbackCheckResponse(malformed);
    expect(parsed.ok).toBe(false);
    expect(parsed.data).toEqual(FEEDBACK_FALLBACK);
  });

  it('falls back safely on empty or null responses', () => {
    for (const empty of ['', '   ', null, undefined, '```json\n```']) {
      const parsed = parseFeedbackCheckResponse(empty);
      expect(parsed.ok).toBe(false);
      expect(parsed.data).toEqual(FEEDBACK_FALLBACK);
    }
  });

  it('parses improvement actions wrapped in code fences and rejects invalid shapes', () => {
    const raw = '```json\n{"actions": ["Action A", "Action B", "Action C"]}\n```';
    const parsed = parseImprovementActionsResponse(raw);
    expect(parsed.ok).toBe(true);
    expect(parsed.actions).toEqual(['Action A', 'Action B', 'Action C']);

    expect(parseImprovementActionsResponse('not json').ok).toBe(false);
    expect(parseImprovementActionsResponse('').ok).toBe(false);
  });
});

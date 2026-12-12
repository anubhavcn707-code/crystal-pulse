import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkFeedbackQuality,
  summarizeEmployeeTrend,
  askHrAssistant
} from '../services/aiService.js';
import { FEEDBACK_FALLBACK } from '../utils/aiParser.js';

describe('aiService resilience, retry, caching, and validation', () => {
  const manager = { id: 'mgr-01', role: 'manager', name: 'Sarah Jenkins' };

  beforeEach(() => {
    sessionStorage.clear();
  });

  it('never calls /api/ai when review input is invalid', async () => {
    const fetchMock = vi.fn();

    await expect(
      checkFeedbackQuality(
        {
          employee_id: 'emp-01',
          month: '2026-12',
          output_quality: 5,
          attendance: 5,
          teamwork: 5,
          comment: 'Too short'
        },
        manager,
        { fetchImpl: fetchMock }
      )
    ).rejects.toThrow();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('strips code fences and retries once if AI returns invalid JSON, then falls back safely', async () => {
    // 1. First response invalid JSON, retry returns fenced valid JSON -> succeeds
    const fetchRetrySuccess = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ content: 'not valid json at all' })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          content:
            '```json\n{"consistent": false, "issue": "Tone mismatch", "suggestion": "Adjust score", "improved_comment": "Delivered solid work overall with one missed deadline."}\n```'
        })
      });

    const validInput = {
      employee_id: 'emp-01',
      month: '2026-12',
      output_quality: 5,
      attendance: 5,
      teamwork: 5,
      comment: 'Missed several deadlines this month and struggled to communicate blockers.'
    };

    const recovered = await checkFeedbackQuality(validInput, manager, {
      fetchImpl: fetchRetrySuccess
    });
    expect(fetchRetrySuccess).toHaveBeenCalledTimes(2);
    expect(recovered.consistent).toBe(false);
    expect(recovered.fallback).toBe(false);

    // 2. Both attempts invalid JSON -> returns safe fallback
    const fetchBothFail = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: 'still not json' })
    });

    const fallback = await checkFeedbackQuality(validInput, manager, {
      fetchImpl: fetchBothFail
    });
    expect(fetchBothFail).toHaveBeenCalledTimes(2);
    expect(fallback).toEqual(FEEDBACK_FALLBACK);
  });

  it('caches employee trend summary per employee + latest review', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        content: 'Scores improved steadily from 4.0 to 5.0 over three months. Keep mentoring peers.'
      })
    });

    const reviews = [
      {
        id: 'rev-1',
        employee_id: 'emp-01',
        month: '2026-12',
        output_quality: 5,
        attendance: 5,
        teamwork: 5,
        comment: 'Led the dashboard latency optimization cleanly.',
        created_at: '2026-12-10T11:05:00Z'
      }
    ];

    const first = await summarizeEmployeeTrend('emp-01', reviews, { fetchImpl: fetchMock });
    expect(first.cached).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const second = await summarizeEmployeeTrend('emp-01', reviews, { fetchImpl: fetchMock });
    expect(second.cached).toBe(true);
    expect(second.summary).toBe(first.summary);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects HR assistant queries from non-managers or out-of-range length', async () => {
    const fetchMock = vi.fn();
    await expect(
      askHrAssistant("Who hasn't been reviewed?", {}, { id: 'emp-01', role: 'employee' }, { fetchImpl: fetchMock })
    ).rejects.toThrow(/only managers/i);

    await expect(
      askHrAssistant('hi', {}, manager, { fetchImpl: fetchMock })
    ).rejects.toThrow(/at least 3/i);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

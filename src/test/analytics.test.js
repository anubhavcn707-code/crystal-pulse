import { describe, expect, it } from 'vitest';
import { EMPLOYEES } from '../data/directory.js';
import { computeHrFacts, getMonthStats, sortReviewsNewestFirst } from '../utils/analytics.js';

describe('Analytics & Overview calculations (Test 9)', () => {
  const sampleReviews = [
    {
      id: '1',
      employee_id: 'emp-01',
      month: '2026-12',
      output_quality: 5,
      attendance: 4,
      teamwork: 5,
      comment: 'Strong execution across all sprint deliverables.',
      created_at: '2026-12-10T10:00:00Z'
    },
    {
      id: '2',
      employee_id: 'emp-02',
      month: '2026-12',
      output_quality: 3,
      attendance: 4,
      teamwork: 4,
      comment: 'Steady progress and dependable standup attendance.',
      created_at: '2026-12-11T10:00:00Z'
    },
    {
      id: '3',
      employee_id: 'emp-05',
      month: '2026-11',
      output_quality: 2,
      attendance: 2,
      teamwork: 2,
      comment: 'Missed sprint commitments and needed support.',
      created_at: '2026-11-28T10:00:00Z'
    },
    {
      id: '4',
      employee_id: 'emp-05',
      month: '2026-12',
      output_quality: 5,
      attendance: 4,
      teamwork: 5,
      comment: 'Major turnaround and delivered ahead of schedule.',
      created_at: '2026-12-12T10:00:00Z'
    }
  ];

  it('computes "X of 20" count, unreviewed employee list, and dimension averages accurately', () => {
    const stats = getMonthStats(sampleReviews, '2026-12');
    expect(stats.reviewedCount).toBe(3);
    expect(stats.totalEmployees).toBe(20);
    expect(stats.notReviewedEmployees).toHaveLength(17);
    expect(stats.notReviewedEmployees.map((e) => e.id)).not.toContain('emp-01');
    expect(stats.notReviewedEmployees.map((e) => e.id)).not.toContain('emp-02');
    expect(stats.notReviewedEmployees.map((e) => e.id)).not.toContain('emp-05');
    expect(stats.notReviewedEmployees.map((e) => e.id)).toContain('emp-03');

    // Averages for 2026-12: Output (5+3+5)/3 = 4.3, Attendance (4+4+4)/3 = 4.0, Teamwork (5+4+5)/3 = 4.7
    expect(stats.averages.output_quality).toBe(4.3);
    expect(stats.averages.attendance).toBe(4.0);
    expect(stats.averages.teamwork).toBe(4.7);
  });

  it('handles months with zero reviews cleanly', () => {
    const stats = getMonthStats(sampleReviews, '2026-01');
    expect(stats.reviewedCount).toBe(0);
    expect(stats.notReviewedEmployees).toHaveLength(EMPLOYEES.length);
    expect(stats.averages.output_quality).toBeNull();
  });

  it('computes deterministic HR facts for most improved and unreviewed staff', () => {
    const facts = computeHrFacts(sampleReviews, '2026-12');
    expect(facts.reviewed_this_month_count).toBe(3);
    expect(facts.not_reviewed_this_month_count).toBe(17);
    expect(facts.most_improved[0].employee_id).toBe('emp-05');
    expect(facts.most_improved[0].overall_change).toBe(2.7);
  });

  it('sorts reviews newest first by month then timestamp', () => {
    const sorted = sortReviewsNewestFirst(sampleReviews);
    expect(sorted[0].id).toBe('4');
    expect(sorted[sorted.length - 1].id).toBe('3');
  });
});

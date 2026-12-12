import { describe, expect, it, vi } from 'vitest';
import {
  fetchAllReviews,
  fetchEmployeeReviews,
  upsertReview
} from '../services/reviewsService.js';

function createMockSupabase() {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    order: vi.fn(() => chain),
    maybeSingle: vi.fn(async () => ({ data: null, error: null })),
    upsert: vi.fn(() => chain),
    single: vi.fn(async () => ({
      data: {
        id: 'uuid-1',
        employee_id: 'emp-01',
        month: '2026-12',
        output_quality: 5,
        attendance: 5,
        teamwork: 5,
        comment: 'Consistent high-quality engineering work throughout December.',
        created_at: '2026-12-12T10:00:00Z'
      },
      error: null
    })),
    then: (resolve) => resolve({ data: [], error: null })
  };

  return {
    from: vi.fn(() => chain),
    chain
  };
}

describe('reviewsService role access & Supabase guardrails (Tests 4 & 6)', () => {
  const manager = { id: 'mgr-01', role: 'manager', name: 'Sarah Jenkins' };
  const emp1 = { id: 'emp-01', role: 'employee', name: 'Maya Lin' };

  it('blocks an employee from querying another employee or fetching all reviews (Test 4)', async () => {
    const mockClient = createMockSupabase();

    await expect(fetchEmployeeReviews('emp-02', emp1, mockClient)).rejects.toThrow(/only view their own/i);
    await expect(fetchAllReviews(emp1, mockClient)).rejects.toThrow(/only managers/i);
    expect(mockClient.from).not.toHaveBeenCalled();
  });

  it('always filters employee queries by their own employee_id', async () => {
    const mockClient = createMockSupabase();
    await fetchEmployeeReviews('emp-01', emp1, mockClient);

    expect(mockClient.from).toHaveBeenCalledWith('reviews');
    expect(mockClient.chain.eq).toHaveBeenCalledWith('employee_id', 'emp-01');
  });

  it('never calls Supabase when review input is invalid or user is not manager (Test 6)', async () => {
    const mockClient = createMockSupabase();

    // Invalid scores and short comment
    await expect(
      upsertReview(
        {
          employee_id: 'emp-01',
          month: '2026-12',
          output_quality: 6,
          attendance: 0,
          teamwork: 3.5,
          comment: 'Too short'
        },
        manager,
        mockClient,
        new Date(2026, 11, 12)
      )
    ).rejects.toThrow();

    // Employee attempting to submit a review
    await expect(
      upsertReview(
        {
          employee_id: 'emp-01',
          month: '2026-12',
          output_quality: 5,
          attendance: 5,
          teamwork: 5,
          comment: 'Valid length comment that exceeds twenty characters easily.'
        },
        emp1,
        mockClient,
        new Date(2026, 11, 12)
      )
    ).rejects.toThrow(/only managers/i);

    expect(mockClient.from).not.toHaveBeenCalled();
  });

  it('upserts with onConflict employee_id,month when valid', async () => {
    const mockClient = createMockSupabase();
    const saved = await upsertReview(
      {
        employee_id: 'emp-01',
        month: '2026-12',
        output_quality: 5,
        attendance: 5,
        teamwork: 5,
        comment: '<b>Great</b> delivery across all sprint deliverables.'
      },
      manager,
      mockClient,
      new Date(2026, 11, 12)
    );

    expect(mockClient.from).toHaveBeenCalledWith('reviews');
    expect(mockClient.chain.upsert).toHaveBeenCalledWith(
      {
        employee_id: 'emp-01',
        month: '2026-12',
        output_quality: 5,
        attendance: 5,
        teamwork: 5,
        comment: 'Great delivery across all sprint deliverables.'
      },
      { onConflict: 'employee_id,month' }
    );
    expect(saved.id).toBe('uuid-1');
  });
});

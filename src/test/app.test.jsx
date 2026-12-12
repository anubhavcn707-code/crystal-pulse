import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { mockChain, mockSupabase } = vi.hoisted(() => {
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    maybeSingle: vi.fn(),
    upsert: vi.fn(),
    single: vi.fn()
  };
  return {
    mockChain: chain,
    mockSupabase: {
      from: vi.fn(() => chain)
    }
  };
});

vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: true,
  supabase: mockSupabase
}));

import { App, SESSION_STORAGE_KEY } from '../App.jsx';
import { THEME_STORAGE_KEY } from '../hooks/useTheme.js';
import { getCurrentMonth } from '../utils/validation.js';

function setupMockReviews(initialRows = []) {
  let rows = [...initialRows];

  mockChain.select.mockImplementation(() => mockChain);
  mockChain.eq.mockImplementation((col, val) => {
    const filtered = rows.filter((r) => r[col] === val);
    return {
      ...mockChain,
      eq: (col2, val2) => ({
        maybeSingle: async () => ({
          data: filtered.find((r) => r[col2] === val2) || null,
          error: null
        })
      }),
      order: () => ({
        order: async () => ({
          data: filtered,
          error: null
        })
      })
    };
  });
  mockChain.order.mockImplementation(() => ({
    order: async () => ({
      data: rows,
      error: null
    })
  }));
  mockChain.upsert.mockImplementation((payload) => {
    const existingIdx = rows.findIndex(
      (r) => r.employee_id === payload.employee_id && r.month === payload.month
    );
    const saved = {
      id: existingIdx >= 0 ? rows[existingIdx].id : `rev-${Date.now()}`,
      ...payload,
      created_at: '2026-12-12T12:00:00Z'
    };
    if (existingIdx >= 0) {
      rows[existingIdx] = saved;
    } else {
      rows = [saved, ...rows];
    }
    return {
      select: () => ({
        single: async () => ({ data: saved, error: null })
      })
    };
  });

  mockSupabase.from.mockClear();
  mockChain.upsert.mockClear();
}

describe('Crystal Pulse UI integration tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }));
  });

  it('enforces role-based UI routing: employee cannot open manager dashboard (Test 4)', async () => {
    setupMockReviews([
      {
        id: 'r1',
        employee_id: 'emp-01',
        month: '2026-12',
        output_quality: 5,
        attendance: 5,
        teamwork: 5,
        comment: 'Excellent collaboration and timely sprint delivery.',
        created_at: '2026-12-10T10:00:00Z'
      },
      {
        id: 'r2',
        employee_id: 'emp-02',
        month: '2026-12',
        output_quality: 2,
        attendance: 2,
        teamwork: 2,
        comment: 'Secret review for emp-02 that emp-01 must never see.',
        created_at: '2026-12-10T10:00:00Z'
      }
    ]);

    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(screen.getByLabelText(/choose account/i), 'emp-01');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/my performance check-ins/i)).toBeInTheDocument();
    expect(screen.queryByText(/monthly check-in review/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/secret review for emp-02/i)).not.toBeInTheDocument();
    expect(screen.getByText(/excellent collaboration/i)).toBeInTheDocument();
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('emp-01');
  });

  it('prevents duplicate insert on existing employee+month and updates after confirmation (Test 5)', async () => {
    const currentMonth = getCurrentMonth();
    setupMockReviews([
      {
        id: 'existing-1',
        employee_id: 'emp-01',
        month: currentMonth,
        output_quality: 4,
        attendance: 4,
        teamwork: 4,
        comment: 'Initial review comment meeting the minimum twenty characters.',
        created_at: '2026-12-05T10:00:00Z'
      }
    ]);

    sessionStorage.setItem(SESSION_STORAGE_KEY, 'mgr-01');
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('review-progress-text')).toHaveTextContent(
        '1 of 20 reviewed this month'
      );
    });

    // Select scores and write an updated comment for emp-01 in currentMonth
    await user.click(screen.getByRole('radio', { name: 'Output Quality 5 out of 5' }));
    await user.click(screen.getByRole('radio', { name: 'Attendance 5 out of 5' }));
    await user.click(screen.getByRole('radio', { name: 'Teamwork 5 out of 5' }));
    await user.type(
      screen.getByLabelText(/written comment/i),
      'Updated performance review with consistently strong execution.'
    );

    await user.click(screen.getByRole('button', { name: /submit review/i }));

    // Confirmation prompt appears; upsert has NOT run yet
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(/already exists/i);
    expect(mockChain.upsert).not.toHaveBeenCalled();

    // Confirm update
    await user.click(within(dialog).getByRole('button', { name: /confirm update/i }));

    await waitFor(() => {
      expect(mockChain.upsert).toHaveBeenCalledTimes(1);
    });
    // Still 1 of 20 reviewed (no duplicate inserted)
    expect(screen.getByTestId('review-progress-text')).toHaveTextContent(
      '1 of 20 reviewed this month'
    );
  });

  it('never calls Supabase when submitting invalid form data (Test 6)', async () => {
    setupMockReviews([]);
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'mgr-01');
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('review-progress-text')).toHaveTextContent(
        '0 of 20 reviewed this month'
      );
    });

    mockSupabase.from.mockClear();
    await user.type(screen.getByLabelText(/written comment/i), 'Too short');
    await user.click(screen.getByRole('button', { name: /submit review/i }));

    expect(await screen.findByText(/comment must be at least 20 characters/i)).toBeInTheDocument();
    expect(mockSupabase.from).not.toHaveBeenCalled();
    expect(mockChain.upsert).not.toHaveBeenCalled();
  });

  it('handles AI failure/timeout gracefully while keeping the rest of the app working (Test 8)', async () => {
    const currentMonth = getCurrentMonth();
    setupMockReviews([
      {
        id: 'r-emp1-1',
        employee_id: 'emp-01',
        month: currentMonth,
        output_quality: 4,
        attendance: 5,
        teamwork: 4,
        comment: 'Great communication and reliable delivery across the sprint.',
        created_at: '2026-12-10T10:00:00Z'
      }
    ]);

    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network timeout'));

    sessionStorage.setItem(SESSION_STORAGE_KEY, 'emp-01');
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/great communication/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /summarise my last 3 months/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/network timeout/i);
    expect(within(alert).getByRole('button', { name: /retry/i })).toBeInTheDocument();

    // Rest of the app (timeline + logout) remains fully functional
    expect(screen.getByText(/great communication/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /log out/i }));
    expect(screen.getByText(/welcome to crystal pulse/i)).toBeInTheDocument();
  });

  it('toggles theme, persists in localStorage, and respects OS preference (Test 10)', async () => {
    setupMockReviews([]);
    // Simulate OS dark mode preference with no saved localStorage override
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(prefers-color-scheme: dark)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }));

    const user = userEvent.setup();
    render(<App />);

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    const toggleBtn = screen.getByRole('button', { name: /switch to light mode/i });
    await user.click(toggleBtn);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    await user.click(screen.getByRole('button', { name: /switch to dark mode/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('renders employee timeline newest first and shows empty state with zero reviews (Test 11)', async () => {
    // 1. Empty state
    setupMockReviews([]);
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'emp-07');
    const { unmount } = render(<App />);

    expect(await screen.findByTestId('empty-reviews-state')).toBeInTheDocument();
    expect(screen.getByText(/no check-ins yet/i)).toBeInTheDocument();
    unmount();

    // 2. Multiple months sorted newest first
    setupMockReviews([
      {
        id: 'old-1',
        employee_id: 'emp-01',
        month: '2026-10',
        output_quality: 3,
        attendance: 4,
        teamwork: 3,
        comment: 'October check-in feedback covering sprint deliverables.',
        created_at: '2026-10-30T10:00:00Z'
      },
      {
        id: 'new-1',
        employee_id: 'emp-01',
        month: '2026-12',
        output_quality: 5,
        attendance: 5,
        teamwork: 5,
        comment: 'December check-in feedback highlighting strong leadership.',
        created_at: '2026-12-10T10:00:00Z'
      },
      {
        id: 'mid-1',
        employee_id: 'emp-01',
        month: '2026-11',
        output_quality: 4,
        attendance: 4,
        teamwork: 4,
        comment: 'November check-in feedback noting steady improvement.',
        created_at: '2026-11-28T10:00:00Z'
      }
    ]);

    sessionStorage.setItem(SESSION_STORAGE_KEY, 'emp-01');
    render(<App />);

    const timeline = await screen.findByRole('list', { name: /performance review timeline/i });
    const items = within(timeline).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('2026-12');
    expect(items[1]).toHaveTextContent('2026-11');
    expect(items[2]).toHaveTextContent('2026-10');
  });

  it('supports clicking unreviewed employee, AI feedback check + Use rewrite, and improvement actions for <= 2.5', async () => {
    const currentMonth = getCurrentMonth();
    setupMockReviews([
      {
        id: 'low-1',
        employee_id: 'emp-03',
        month: currentMonth,
        output_quality: 2,
        attendance: 2,
        teamwork: 2,
        comment: 'Missed multiple morning check-ins and delivered incomplete specs.',
        created_at: '2026-12-11T16:45:00Z'
      }
    ]);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const parsed = JSON.parse(init.body);
      if (parsed.task === 'feedback_check') {
        return {
          ok: true,
          json: async () => ({
            content: JSON.stringify({
              consistent: false,
              issue: 'Comment mentions missed deadlines despite 5/5 scores.',
              suggestion: 'Clarify strengths or adjust scores to match.',
              improved_comment: 'Delivered solid features, though sprint deadlines slipped twice.'
            })
          })
        };
      }
      if (parsed.task === 'improvement_actions') {
        return {
          ok: true,
          json: async () => ({
            content: JSON.stringify({
              actions: [
                'Set daily 15-minute morning check-ins for two weeks.',
                'Review spec acceptance criteria before starting implementation.',
                'Pair with a senior analyst on sprint estimation.'
              ]
            })
          })
        };
      }
      return { ok: true, json: async () => ({ content: 'OK' }) };
    });

    sessionStorage.setItem(SESSION_STORAGE_KEY, 'mgr-01');
    const user = userEvent.setup();
    render(<App />);

    // Click an unreviewed employee chip (e.g., Maya Lin -> emp-01)
    const unreviewedList = await screen.findByTestId('not-reviewed-list');
    await user.click(within(unreviewedList).getByRole('button', { name: 'Maya Lin' }));
    expect(screen.getByLabelText(/^employee$/i)).toHaveValue('emp-01');

    // Keyboard navigation on ScoreSelector
    const out1 = screen.getByRole('radio', { name: 'Output Quality 1 out of 5' });
    out1.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Output Quality 2 out of 5' })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    await user.click(screen.getByRole('radio', { name: 'Output Quality 5 out of 5' }));
    await user.click(screen.getByRole('radio', { name: 'Attendance 5 out of 5' }));
    await user.click(screen.getByRole('radio', { name: 'Teamwork 5 out of 5' }));
    await user.type(
      screen.getByLabelText(/written comment/i),
      'Missed several deadlines and struggled with communication.'
    );

    await user.click(screen.getByRole('button', { name: /ai check my feedback/i }));
    expect(await screen.findByText(/comment mentions missed deadlines/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /use rewrite/i }));
    expect(screen.getByLabelText(/written comment/i)).toHaveValue(
      'Delivered solid features, though sprint deadlines slipped twice.'
    );

    // Improvement actions for review with avg <= 2.5
    await user.click(screen.getByRole('button', { name: /suggest improvement actions/i }));
    expect(await screen.findByText(/set daily 15-minute morning check-ins/i)).toBeInTheDocument();
  });
});

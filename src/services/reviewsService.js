import { supabase } from '../lib/supabaseClient.js';
import { DEMO_SEED_REVIEWS } from '../data/seedData.js';
import { sortReviewsNewestFirst } from '../utils/analytics.js';
import {
  validateEmployeeId,
  validateManagerRole,
  validateMonth,
  validateReviewInput
} from '../utils/validation.js';

const DEMO_STORAGE_KEY = 'crystal_pulse_demo_reviews_v1';

function readDemoStore() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage read issues
  }
  return [...DEMO_SEED_REVIEWS];
}

function writeDemoStore(reviews) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(reviews));
  } catch {
    // ignore storage write issues
  }
}

/**
 * Fetches all reviews (manager-only).
 */
export async function fetchAllReviews(currentUser, client = supabase) {
  const roleCheck = validateManagerRole(currentUser);
  if (!roleCheck.valid) {
    throw new Error(roleCheck.error);
  }

  if (!client) {
    return sortReviewsNewestFirst(readDemoStore());
  }

  const { data, error } = await client
    .from('reviews')
    .select('id, employee_id, month, output_quality, attendance, teamwork, comment, created_at')
    .order('month', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Failed to load reviews.');
  }

  return sortReviewsNewestFirst(data || []);
}

/**
 * Fetches reviews strictly for a single employee.
 * Enforces role-based access: employees can ONLY query their own employee_id.
 */
export async function fetchEmployeeReviews(employeeId, currentUser, client = supabase) {
  if (!currentUser) {
    throw new Error('Authentication required.');
  }

  const empCheck = validateEmployeeId(employeeId);
  if (!empCheck.valid) {
    throw new Error(empCheck.error);
  }

  if (currentUser.role === 'employee' && currentUser.id !== employeeId) {
    throw new Error('Access denied: employees can only view their own reviews.');
  }

  if (currentUser.role !== 'manager' && currentUser.role !== 'employee') {
    throw new Error('Access denied: unrecognized role.');
  }

  // Always scope the query to the permitted employee_id
  const scopedEmployeeId = currentUser.role === 'employee' ? currentUser.id : employeeId;

  if (!client) {
    const rows = readDemoStore().filter((r) => r.employee_id === scopedEmployeeId);
    return sortReviewsNewestFirst(rows);
  }

  const { data, error } = await client
    .from('reviews')
    .select('id, employee_id, month, output_quality, attendance, teamwork, comment, created_at')
    .eq('employee_id', scopedEmployeeId)
    .order('month', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Failed to load your reviews.');
  }

  return sortReviewsNewestFirst(data || []);
}

/**
 * Checks whether a review already exists for (employee_id, month).
 */
export async function findExistingReview(employeeId, month, currentUser, client = supabase) {
  const roleCheck = validateManagerRole(currentUser);
  if (!roleCheck.valid) {
    throw new Error(roleCheck.error);
  }

  const empCheck = validateEmployeeId(employeeId);
  if (!empCheck.valid) {
    throw new Error(empCheck.error);
  }

  const monthCheck = validateMonth(month);
  if (!monthCheck.valid) {
    throw new Error(monthCheck.error);
  }

  if (!client) {
    return (
      readDemoStore().find((r) => r.employee_id === employeeId && r.month === month) || null
    );
  }

  const { data, error } = await client
    .from('reviews')
    .select('id, employee_id, month, output_quality, attendance, teamwork, comment, created_at')
    .eq('employee_id', employeeId)
    .eq('month', month)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Failed to check existing review.');
  }

  return data || null;
}

/**
 * Validates and upserts a review (never inserts a duplicate for the same employee_id + month).
 * Never calls Supabase if validation fails.
 */
export async function upsertReview(input, currentUser, client = supabase, referenceDate = new Date()) {
  const validation = validateReviewInput(input, currentUser, referenceDate);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0] || 'Invalid review input.';
    const err = new Error(firstError);
    err.validationErrors = validation.errors;
    throw err;
  }

  const payload = validation.sanitized;

  if (!client) {
    const store = readDemoStore();
    const existingIdx = store.findIndex(
      (r) => r.employee_id === payload.employee_id && r.month === payload.month
    );
    const nowIso = new Date().toISOString();
    let saved;
    if (existingIdx >= 0) {
      saved = {
        ...store[existingIdx],
        ...payload,
        created_at: nowIso
      };
      store[existingIdx] = saved;
    } else {
      saved = {
        id: `demo-rev-${Date.now()}`,
        ...payload,
        created_at: nowIso
      };
      store.push(saved);
    }
    writeDemoStore(store);
    return saved;
  }

  const { data, error } = await client
    .from('reviews')
    .upsert(payload, { onConflict: 'employee_id,month' })
    .select('id, employee_id, month, output_quality, attendance, teamwork, comment, created_at')
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to save review.');
  }

  return data;
}

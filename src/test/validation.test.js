import { describe, expect, it } from 'vitest';
import {
  calculateAverage,
  getCurrentMonth,
  sanitizeComment,
  validateComment,
  validateEmployeeId,
  validateHrQuestion,
  validateManagerRole,
  validateMonth,
  validateReviewInput,
  validateScore
} from '../utils/validation.js';

describe('Validation module', () => {
  describe('Score validation (Test 1)', () => {
    it('rejects 0, 6, 3.5, "abc", null, NaN, and string integers', () => {
      for (const bad of [0, 6, 3.5, 'abc', '5', null, undefined, Number.NaN, -1, Infinity]) {
        const res = validateScore(bad, 'Output Quality');
        expect(res.valid).toBe(false);
        expect(res.error).toBeTruthy();
      }
    });

    it('accepts integers 1 through 5 including boundary values 1 and 5', () => {
      for (const good of [1, 2, 3, 4, 5]) {
        const res = validateScore(good, 'Output Quality');
        expect(res.valid).toBe(true);
        expect(res.value).toBe(good);
      }
    });
  });

  describe('Comment validation & sanitization (Test 2)', () => {
    it('rejects empty, whitespace-only, 19-char, and 1001-char comments', () => {
      expect(validateComment('').valid).toBe(false);
      expect(validateComment('     \n\t   ').valid).toBe(false);
      expect(validateComment('1234567890123456789').valid).toBe(false); // 19 chars
      expect(validateComment('a'.repeat(1001)).valid).toBe(false);
    });

    it('accepts 20-char and 1000-char comments', () => {
      expect(validateComment('a'.repeat(20)).valid).toBe(true);
      expect(validateComment('b'.repeat(1000)).valid).toBe(true);
    });

    it('strips HTML and script tags to prevent XSS', () => {
      const dirty = '<script>alert("xss")</script><b>Great</b> delivery across all sprints.';
      const cleaned = sanitizeComment(dirty);
      expect(cleaned).toBe('Great delivery across all sprints.');
      expect(cleaned).not.toContain('<script');
      expect(cleaned).not.toContain('alert');

      const validated = validateComment(dirty);
      expect(validated.valid).toBe(true);
      expect(validated.value).toBe('Great delivery across all sprints.');

      // A comment that is only a script tag becomes empty and is rejected
      expect(validateComment('<script>alert(1)</script>').valid).toBe(false);
    });
  });

  describe('Month validation (Test 3)', () => {
    const refDate = new Date(2026, 11, 12); // Dec 2026 => 2026-12

    it('rejects invalid month formats and future months', () => {
      expect(validateMonth('2026-13', refDate).valid).toBe(false);
      expect(validateMonth('2026-00', refDate).valid).toBe(false);
      expect(validateMonth('26-01', refDate).valid).toBe(false);
      expect(validateMonth('2027-01', refDate).valid).toBe(false);
      expect(validateMonth('', refDate).valid).toBe(false);
    });

    it('accepts current month and past months in YYYY-MM', () => {
      expect(getCurrentMonth(refDate)).toBe('2026-12');
      expect(validateMonth('2026-12', refDate).valid).toBe(true);
      expect(validateMonth('2026-01', refDate).valid).toBe(true);
    });
  });

  describe('Employee ID, role, HR question, and full review validation', () => {
    it('rejects unknown employee IDs and non-manager roles', () => {
      expect(validateEmployeeId('emp-99').valid).toBe(false);
      expect(validateEmployeeId('emp-01').valid).toBe(true);
      expect(validateManagerRole({ id: 'emp-01', role: 'employee' }).valid).toBe(false);
      expect(validateManagerRole({ id: 'mgr-01', role: 'manager' }).valid).toBe(true);
    });

    it('validates HR question length (3-300 chars) and strips HTML', () => {
      expect(validateHrQuestion('hi').valid).toBe(false);
      expect(validateHrQuestion('a'.repeat(301)).valid).toBe(false);
      const ok = validateHrQuestion('  <b>Who</b> improved most?  ');
      expect(ok.valid).toBe(true);
      expect(ok.value).toBe('Who improved most?');
    });

    it('returns sanitized review payload when valid and field errors when invalid', () => {
      const refDate = new Date(2026, 11, 12);
      const manager = { id: 'mgr-01', role: 'manager' };
      const good = validateReviewInput(
        {
          employee_id: 'emp-01',
          month: '2026-12',
          output_quality: 5,
          attendance: 4,
          teamwork: 5,
          comment: '  <p>Consistent delivery and clear communication.</p>  '
        },
        manager,
        refDate
      );
      expect(good.valid).toBe(true);
      expect(good.sanitized.comment).toBe('Consistent delivery and clear communication.');

      const bad = validateReviewInput(
        {
          employee_id: 'unknown',
          month: '2026-13',
          output_quality: 0,
          attendance: 3.5,
          teamwork: null,
          comment: 'too short'
        },
        { id: 'emp-01', role: 'employee' },
        refDate
      );
      expect(bad.valid).toBe(false);
      expect(bad.sanitized).toBeNull();
      expect(Object.keys(bad.errors)).toEqual(
        expect.arrayContaining([
          'role',
          'employee_id',
          'month',
          'output_quality',
          'attendance',
          'teamwork',
          'comment'
        ])
      );
    });
  });

  describe('Average calculation (Test 12)', () => {
    it('computes the exact average rounded to 1 decimal place', () => {
      expect(calculateAverage({ output_quality: 5, attendance: 4, teamwork: 5 })).toBe(4.7);
      expect(calculateAverage({ output_quality: 4, attendance: 4, teamwork: 3 })).toBe(3.7);
      expect(calculateAverage({ output_quality: 5, attendance: 5, teamwork: 5 })).toBe(5.0);
      expect(calculateAverage({ output_quality: 2, attendance: 3, teamwork: 2 })).toBe(2.3);
      expect(calculateAverage({ output_quality: 1, attendance: 2, teamwork: 2 })).toBe(1.7);
    });
  });
});

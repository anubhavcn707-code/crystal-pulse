import { EMPLOYEE_IDS } from '../data/directory.js';

export const SCORE_MIN = 1;
export const SCORE_MAX = 5;
export const COMMENT_MIN_LENGTH = 20;
export const COMMENT_MAX_LENGTH = 1000;
export const HR_QUESTION_MIN_LENGTH = 3;
export const HR_QUESTION_MAX_LENGTH = 300;
export const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Returns the current month in YYYY-MM format using local calendar date.
 */
export function getCurrentMonth(referenceDate = new Date()) {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Strips script/style blocks and all HTML tags to prevent XSS, then trims whitespace.
 */
export function sanitizeText(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Sanitizes comment while preserving intentional line breaks, stripping HTML tags and trimming.
 */
export function sanitizeComment(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]*>/g, '')
    .trim();
}

export function validateScore(score, label = 'Score') {
  if (typeof score !== 'number' || !Number.isInteger(score) || Number.isNaN(score)) {
    return { valid: false, error: `${label} must be a whole number between 1 and 5.` };
  }
  if (score < SCORE_MIN || score > SCORE_MAX) {
    return { valid: false, error: `${label} must be between 1 and 5.` };
  }
  return { valid: true, value: score, error: '' };
}

export function validateComment(rawComment) {
  if (typeof rawComment !== 'string') {
    return { valid: false, value: '', error: 'Comment is required.' };
  }
  const cleaned = sanitizeComment(rawComment);
  if (cleaned.length === 0) {
    return { valid: false, value: '', error: 'Comment cannot be empty or whitespace only.' };
  }
  if (cleaned.length < COMMENT_MIN_LENGTH) {
    return {
      valid: false,
      value: cleaned,
      error: `Comment must be at least ${COMMENT_MIN_LENGTH} characters (currently ${cleaned.length}).`
    };
  }
  if (cleaned.length > COMMENT_MAX_LENGTH) {
    return {
      valid: false,
      value: cleaned,
      error: `Comment must be ${COMMENT_MAX_LENGTH} characters or fewer (currently ${cleaned.length}).`
    };
  }
  return { valid: true, value: cleaned, error: '' };
}

export function validateMonth(month, referenceDate = new Date()) {
  if (typeof month !== 'string' || !MONTH_REGEX.test(month)) {
    return { valid: false, error: 'Month must use YYYY-MM format (01-12).' };
  }
  const currentMonth = getCurrentMonth(referenceDate);
  if (month > currentMonth) {
    return { valid: false, error: `Month cannot be in the future (latest allowed: ${currentMonth}).` };
  }
  return { valid: true, value: month, error: '' };
}

export function validateEmployeeId(employeeId) {
  if (typeof employeeId !== 'string' || !EMPLOYEE_IDS.has(employeeId)) {
    return { valid: false, error: 'Please select a valid employee from the directory.' };
  }
  return { valid: true, value: employeeId, error: '' };
}

export function validateManagerRole(user) {
  if (!user || user.role !== 'manager') {
    return { valid: false, error: 'Only managers are authorized to perform this action.' };
  }
  return { valid: true, error: '' };
}

export function validateHrQuestion(rawQuestion) {
  if (typeof rawQuestion !== 'string') {
    return { valid: false, value: '', error: 'Please enter a question.' };
  }
  const cleaned = sanitizeText(rawQuestion);
  if (cleaned.length < HR_QUESTION_MIN_LENGTH) {
    return {
      valid: false,
      value: cleaned,
      error: `Question must be at least ${HR_QUESTION_MIN_LENGTH} characters.`
    };
  }
  if (cleaned.length > HR_QUESTION_MAX_LENGTH) {
    return {
      valid: false,
      value: cleaned,
      error: `Question must be ${HR_QUESTION_MAX_LENGTH} characters or fewer.`
    };
  }
  return { valid: true, value: cleaned, error: '' };
}

export function validateReviewInput(input, currentUser, referenceDate = new Date()) {
  const errors = {};

  const roleCheck = validateManagerRole(currentUser);
  if (!roleCheck.valid) {
    errors.role = roleCheck.error;
  }

  const employeeCheck = validateEmployeeId(input?.employee_id);
  if (!employeeCheck.valid) {
    errors.employee_id = employeeCheck.error;
  }

  const monthCheck = validateMonth(input?.month, referenceDate);
  if (!monthCheck.valid) {
    errors.month = monthCheck.error;
  }

  const outputCheck = validateScore(input?.output_quality, 'Output Quality');
  if (!outputCheck.valid) {
    errors.output_quality = outputCheck.error;
  }

  const attendanceCheck = validateScore(input?.attendance, 'Attendance');
  if (!attendanceCheck.valid) {
    errors.attendance = attendanceCheck.error;
  }

  const teamworkCheck = validateScore(input?.teamwork, 'Teamwork');
  if (!teamworkCheck.valid) {
    errors.teamwork = teamworkCheck.error;
  }

  const commentCheck = validateComment(input?.comment);
  if (!commentCheck.valid) {
    errors.comment = commentCheck.error;
  }

  const valid = Object.keys(errors).length === 0;

  return {
    valid,
    errors,
    sanitized: valid
      ? {
          employee_id: employeeCheck.value,
          month: monthCheck.value,
          output_quality: outputCheck.value,
          attendance: attendanceCheck.value,
          teamwork: teamworkCheck.value,
          comment: commentCheck.value
        }
      : null
  };
}

/**
 * Calculates the average of the 3 review dimensions, rounded to 1 decimal place.
 */
export function calculateAverage(review) {
  if (!review) {
    return 0;
  }
  const { output_quality, attendance, teamwork } = review;
  if (
    typeof output_quality !== 'number' ||
    typeof attendance !== 'number' ||
    typeof teamwork !== 'number' ||
    Number.isNaN(output_quality) ||
    Number.isNaN(attendance) ||
    Number.isNaN(teamwork)
  ) {
    return 0;
  }
  const raw = (output_quality + attendance + teamwork) / 3;
  return Math.round(raw * 10) / 10;
}

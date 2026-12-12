import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EMPLOYEES, getEmployeeById } from '../data/directory.js';
import {
  fetchAllReviews,
  findExistingReview,
  upsertReview
} from '../services/reviewsService.js';
import {
  askHrAssistant,
  checkFeedbackQuality,
  suggestImprovementActions
} from '../services/aiService.js';
import { computeHrFacts, getMonthStats } from '../utils/analytics.js';
import {
  COMMENT_MAX_LENGTH,
  COMMENT_MIN_LENGTH,
  calculateAverage,
  getCurrentMonth,
  sanitizeComment,
  validateHrQuestion,
  validateMonth,
  validateReviewInput
} from '../utils/validation.js';
import { useCooldown } from '../hooks/useCooldown.js';
import { ScoreSelector } from './ScoreSelector.jsx';
import { ConfirmDialog } from './ConfirmDialog.jsx';

const HR_SAMPLE_QUESTIONS = [
  "Who hasn't been reviewed this month?",
  'Who improved the most?'
];

export function ManagerDashboard({ user, onToast }) {
  const currentMonth = getCurrentMonth();

  const [allReviews, setAllReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Form state
  const [employeeId, setEmployeeId] = useState(EMPLOYEES[0].id);
  const [month, setMonth] = useState(currentMonth);
  const [outputQuality, setOutputQuality] = useState(null);
  const [attendance, setAttendance] = useState(null);
  const [teamwork, setTeamwork] = useState(null);
  const [comment, setComment] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  // Upsert confirmation modal state
  const [confirmPayload, setConfirmPayload] = useState(null);

  // AI Feedback Check state
  const [feedbackCheck, setFeedbackCheck] = useState(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const feedbackCooldown = useCooldown(2000);

  // AI Improvement Actions state keyed by review id / employee-month
  const [actionsByReview, setActionsByReview] = useState({});
  const [actionsLoadingKey, setActionsLoadingKey] = useState('');
  const [actionsErrorByKey, setActionsErrorByKey] = useState({});
  const actionsCooldown = useCooldown(2000);

  // AI HR Assistant state
  const [hrQuestion, setHrQuestion] = useState('');
  const [hrQuestionError, setHrQuestionError] = useState('');
  const [hrAnswer, setHrAnswer] = useState('');
  const [hrLoading, setHrLoading] = useState(false);
  const [hrError, setHrError] = useState('');
  const hrCooldown = useCooldown(2000);

  const loadReviews = useCallback(async () => {
    if (!user || user.role !== 'manager') return;
    setIsLoading(true);
    setLoadError('');
    try {
      const rows = await fetchAllReviews(user);
      setAllReviews(rows);
    } catch (err) {
      const msg = err?.message || 'Unable to load reviews.';
      setLoadError(msg);
      onToast?.(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [user, onToast]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const effectiveMonth = useMemo(() => {
    const check = validateMonth(month);
    return check.valid ? month : currentMonth;
  }, [month, currentMonth]);

  const monthStats = useMemo(
    () => getMonthStats(allReviews, effectiveMonth),
    [allReviews, effectiveMonth]
  );

  if (!user || user.role !== 'manager') {
    return (
      <section className="card" role="alert">
        <h2>Access Denied</h2>
        <p className="muted-text">Only managers can access the Manager Dashboard.</p>
      </section>
    );
  }

  const sanitizedCommentLength = sanitizeComment(comment).length;

  function buildFormInput() {
    return {
      employee_id: employeeId,
      month,
      output_quality: outputQuality,
      attendance,
      teamwork,
      comment
    };
  }

  function handleSelectUnreviewed(empId) {
    setEmployeeId(empId);
    setOutputQuality(null);
    setAttendance(null);
    setTeamwork(null);
    setComment('');
    setFieldErrors({});
    setFeedbackCheck(null);
    setFeedbackError('');
  }

  function handleEditExistingReview(review) {
    setEmployeeId(review.employee_id);
    setMonth(review.month);
    setOutputQuality(review.output_quality);
    setAttendance(review.attendance);
    setTeamwork(review.teamwork);
    setComment(review.comment);
    setFieldErrors({});
    setFeedbackCheck(null);
    setFeedbackError('');
  }

  async function executeSave(payload, isUpdate) {
    setIsSaving(true);
    try {
      const saved = await upsertReview(payload, user);
      setAllReviews((prev) => {
        const filtered = prev.filter(
          (r) => !(r.employee_id === saved.employee_id && r.month === saved.month)
        );
        return [saved, ...filtered];
      });
      const emp = getEmployeeById(saved.employee_id);
      const empName = emp ? emp.name : saved.employee_id;
      onToast?.(
        isUpdate
          ? `Updated review for ${empName} (${saved.month}).`
          : `Saved review for ${empName} (${saved.month}).`,
        'success'
      );
      setFeedbackCheck(null);
      setConfirmPayload(null);
    } catch (err) {
      if (err?.validationErrors) {
        setFieldErrors(err.validationErrors);
      }
      onToast?.(err?.message || 'Failed to save review.', 'error');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSaving) return;

    const input = buildFormInput();
    const validation = validateReviewInput(input, user);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      onToast?.('Please fix the highlighted validation errors.', 'error');
      return;
    }

    setFieldErrors({});

    try {
      const existingInState = allReviews.find(
        (r) => r.employee_id === validation.sanitized.employee_id && r.month === validation.sanitized.month
      );
      const existing =
        existingInState ||
        (await findExistingReview(
          validation.sanitized.employee_id,
          validation.sanitized.month,
          user
        ));

      if (existing) {
        setConfirmPayload(validation.sanitized);
        return;
      }

      await executeSave(validation.sanitized, false);
    } catch (err) {
      onToast?.(err?.message || 'Unable to verify existing review.', 'error');
    }
  }

  async function handleAiFeedbackCheck() {
    if (feedbackLoading || feedbackCooldown.isCoolingDown) return;

    const input = buildFormInput();
    const validation = validateReviewInput(input, user);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setFeedbackError('Complete all scores and a valid comment (20–1000 chars) before checking.');
      return;
    }

    setFieldErrors({});
    feedbackCooldown.triggerCooldown();
    setFeedbackLoading(true);
    setFeedbackError('');

    try {
      const result = await checkFeedbackQuality(input, user);
      setFeedbackCheck(result);
    } catch (err) {
      setFeedbackError(err?.message || 'AI feedback check failed.');
    } finally {
      setFeedbackLoading(false);
    }
  }

  function handleApplyRewrite() {
    if (!feedbackCheck?.improved_comment) return;
    setComment(feedbackCheck.improved_comment);
    setFieldErrors((prev) => ({ ...prev, comment: undefined }));
  }

  async function handleSuggestActions(review) {
    const key = `${review.employee_id}-${review.month}`;
    if (actionsLoadingKey || actionsCooldown.isCoolingDown) return;

    const emp = getEmployeeById(review.employee_id);
    const empName = emp ? emp.name : review.employee_id;

    actionsCooldown.triggerCooldown();
    setActionsLoadingKey(key);
    setActionsErrorByKey((prev) => ({ ...prev, [key]: '' }));

    try {
      const actions = await suggestImprovementActions(review, empName, user);
      setActionsByReview((prev) => ({ ...prev, [key]: actions }));
    } catch (err) {
      setActionsErrorByKey((prev) => ({
        ...prev,
        [key]: err?.message || 'Could not load improvement actions.'
      }));
    } finally {
      setActionsLoadingKey('');
    }
  }

  async function handleAskHr(questionOverride) {
    const raw = typeof questionOverride === 'string' ? questionOverride : hrQuestion;
    if (typeof questionOverride === 'string') {
      setHrQuestion(questionOverride);
    }
    if (hrLoading || hrCooldown.isCoolingDown) return;

    const check = validateHrQuestion(raw);
    if (!check.valid) {
      setHrQuestionError(check.error);
      return;
    }

    setHrQuestionError('');
    hrCooldown.triggerCooldown();
    setHrLoading(true);
    setHrError('');

    try {
      const facts = computeHrFacts(allReviews, effectiveMonth);
      const answer = await askHrAssistant(check.value, facts, user);
      setHrAnswer(answer);
    } catch (err) {
      setHrError(err?.message || 'HR assistant is currently unavailable.');
    } finally {
      setHrLoading(false);
    }
  }

  const progressPercent = Math.round(
    (monthStats.reviewedCount / monthStats.totalEmployees) * 100
  );

  const selectedEmployeeObj = getEmployeeById(confirmPayload?.employee_id);

  return (
    <div className="dashboard-grid">
      <div className="stack">
        <section className="card">
          <h1>Monthly Check-In Review</h1>
          <p className="muted-text">
            Submit or update monthly scores (1–5) and constructive written feedback.
          </p>

          <form onSubmit={handleSubmit} className="form-grid" noValidate>
            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="review-employee" className="field-label">
                  Employee
                </label>
                <select
                  id="review-employee"
                  className={`select ${fieldErrors.employee_id ? 'input-error' : ''}`}
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, employee_id: undefined }));
                  }}
                >
                  {EMPLOYEES.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.department})
                    </option>
                  ))}
                </select>
                {fieldErrors.employee_id && (
                  <span className="error-text" role="alert">
                    {fieldErrors.employee_id}
                  </span>
                )}
              </div>

              <div className="field">
                <label htmlFor="review-month" className="field-label">
                  Month (YYYY-MM)
                </label>
                <input
                  id="review-month"
                  type="month"
                  max={currentMonth}
                  className={`input ${fieldErrors.month ? 'input-error' : ''}`}
                  value={month}
                  onChange={(e) => {
                    const nextMonth = e.target.value;
                    setMonth(nextMonth);
                    const check = validateMonth(nextMonth);
                    setFieldErrors((prev) => ({
                      ...prev,
                      month: check.valid ? undefined : check.error
                    }));
                  }}
                />
                {fieldErrors.month && (
                  <span className="error-text" role="alert">
                    {fieldErrors.month}
                  </span>
                )}
              </div>
            </div>

            <ScoreSelector
              label="Output Quality"
              value={outputQuality}
              onChange={(val) => {
                setOutputQuality(val);
                setFieldErrors((prev) => ({ ...prev, output_quality: undefined }));
              }}
              error={fieldErrors.output_quality}
            />

            <ScoreSelector
              label="Attendance"
              value={attendance}
              onChange={(val) => {
                setAttendance(val);
                setFieldErrors((prev) => ({ ...prev, attendance: undefined }));
              }}
              error={fieldErrors.attendance}
            />

            <ScoreSelector
              label="Teamwork"
              value={teamwork}
              onChange={(val) => {
                setTeamwork(val);
                setFieldErrors((prev) => ({ ...prev, teamwork: undefined }));
              }}
              error={fieldErrors.teamwork}
            />

            <div className="field">
              <div className="field-meta">
                <label htmlFor="review-comment" className="field-label">
                  Written Comment
                </label>
                <span aria-live="polite">
                  {sanitizedCommentLength} / {COMMENT_MAX_LENGTH} characters (min {COMMENT_MIN_LENGTH})
                </span>
              </div>
              <textarea
                id="review-comment"
                className={`textarea ${fieldErrors.comment ? 'input-error' : ''}`}
                value={comment}
                placeholder="Share specific observations on deliverables, reliability, and collaboration..."
                onChange={(e) => {
                  setComment(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, comment: undefined }));
                }}
              />
              {fieldErrors.comment && (
                <span className="error-text" role="alert">
                  {fieldErrors.comment}
                </span>
              )}
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleAiFeedbackCheck}
                disabled={feedbackLoading || feedbackCooldown.isCoolingDown || isSaving}
              >
                {feedbackLoading ? 'Checking feedback...' : 'AI check my feedback'}
              </button>

              <button type="submit" className="btn btn-primary" disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Submit Review'}
              </button>
            </div>
          </form>

          {feedbackError && (
            <div className="ai-panel ai-panel-error" role="alert">
              <p>{feedbackError}</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAiFeedbackCheck}
                disabled={feedbackLoading || feedbackCooldown.isCoolingDown}
              >
                Retry
              </button>
            </div>
          )}

          {feedbackCheck && !feedbackError && (
            <div
              className={`ai-panel ${
                feedbackCheck.consistent === false || feedbackCheck.fallback
                  ? 'ai-panel-warning'
                  : ''
              }`}
              aria-live="polite"
            >
              <div className="review-row-head">
                <strong>AI Feedback Quality Check</strong>
                {feedbackCheck.consistent === true && (
                  <span className="badge badge-success">Consistent</span>
                )}
                {feedbackCheck.consistent === false && (
                  <span className="badge badge-warning">Needs Alignment</span>
                )}
                {feedbackCheck.consistent === null && (
                  <span className="badge badge-warning">Manual Review</span>
                )}
              </div>

              {feedbackCheck.issue && (
                <p style={{ marginTop: '0.5rem', marginBottom: '0.35rem' }}>
                  <strong>Observation:</strong> {feedbackCheck.issue}
                </p>
              )}
              {feedbackCheck.suggestion && (
                <p style={{ marginBottom: '0.5rem' }}>
                  <strong>Suggestion:</strong> {feedbackCheck.suggestion}
                </p>
              )}
              {feedbackCheck.improved_comment && (
                <div className="stack" style={{ gap: '0.5rem' }}>
                  <p style={{ marginBottom: 0 }}>
                    <strong>Suggested rewrite:</strong> {feedbackCheck.improved_comment}
                  </p>
                  <div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handleApplyRewrite}
                    >
                      Use rewrite
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="card">
          <h2>Reviews for {effectiveMonth}</h2>
          {isLoading ? (
            <div className="stack" aria-busy="true">
              <div className="skeleton" style={{ height: '72px' }} />
              <div className="skeleton" style={{ height: '72px' }} />
            </div>
          ) : loadError ? (
            <div role="alert">
              <p className="error-text">{loadError}</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={loadReviews}>
                Retry
              </button>
            </div>
          ) : monthStats.monthReviews.length === 0 ? (
            <p className="muted-text">No reviews submitted for {effectiveMonth} yet.</p>
          ) : (
            <div className="stack">
              {monthStats.monthReviews.map((review) => {
                const emp = getEmployeeById(review.employee_id);
                const avg = calculateAverage(review);
                const key = `${review.employee_id}-${review.month}`;
                const actions = actionsByReview[key];
                const actionsErr = actionsErrorByKey[key];
                const isLowAverage = avg <= 2.5;

                return (
                  <article key={review.id || key} className="review-row">
                    <div className="review-row-head">
                      <div>
                        <strong>{emp ? emp.name : review.employee_id}</strong>{' '}
                        <span className="muted-text">· Avg {avg.toFixed(1)}/5</span>
                      </div>
                      <div className="btn-row">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleEditExistingReview(review)}
                        >
                          Edit
                        </button>
                        {isLowAverage && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleSuggestActions(review)}
                            disabled={actionsLoadingKey === key || actionsCooldown.isCoolingDown}
                          >
                            {actionsLoadingKey === key
                              ? 'Generating...'
                              : 'Suggest improvement actions'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="score-pills" style={{ marginBottom: '0.25rem' }}>
                      <span className="score-pill">Output: {review.output_quality}</span>
                      <span className="score-pill">Attendance: {review.attendance}</span>
                      <span className="score-pill">Teamwork: {review.teamwork}</span>
                    </div>

                    <p style={{ marginBottom: 0 }}>{review.comment}</p>

                    {actionsErr && (
                      <div className="ai-panel ai-panel-error" role="alert">
                        <p>{actionsErr}</p>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleSuggestActions(review)}
                          disabled={actionsCooldown.isCoolingDown}
                        >
                          Retry
                        </button>
                      </div>
                    )}

                    {actions && actions.length > 0 && (
                      <div className="ai-panel" aria-live="polite">
                        <strong>Suggested Improvement Actions</strong>
                        <ol className="actions-list">
                          {actions.map((action, idx) => (
                            <li key={idx}>{action}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <aside className="stack">
        <section className="card" aria-label="Monthly overview">
          <h2>Team Overview ({effectiveMonth})</h2>
          <p className="field-label" data-testid="review-progress-text">
            {monthStats.reviewedCount} of {monthStats.totalEmployees} reviewed this month
          </p>

          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={monthStats.reviewedCount}
            aria-valuemin={0}
            aria-valuemax={monthStats.totalEmployees}
            aria-label="Monthly review completion"
          >
            <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
          </div>

          <h3>Team Averages</h3>
          <div className="stat-row">
            <div className="stat-box">
              <span className="stat-label">Output Quality</span>
              <span className="stat-value">
                {monthStats.averages.output_quality !== null
                  ? monthStats.averages.output_quality.toFixed(1)
                  : '—'}
              </span>
            </div>
            <div className="stat-box">
              <span className="stat-label">Attendance</span>
              <span className="stat-value">
                {monthStats.averages.attendance !== null
                  ? monthStats.averages.attendance.toFixed(1)
                  : '—'}
              </span>
            </div>
            <div className="stat-box">
              <span className="stat-label">Teamwork</span>
              <span className="stat-value">
                {monthStats.averages.teamwork !== null
                  ? monthStats.averages.teamwork.toFixed(1)
                  : '—'}
              </span>
            </div>
          </div>

          <div style={{ marginTop: '1.15rem' }}>
            <h3>Not yet reviewed ({monthStats.notReviewedEmployees.length})</h3>
            {monthStats.notReviewedEmployees.length === 0 ? (
              <p className="muted-text">All 20 employees have been reviewed for {effectiveMonth}.</p>
            ) : (
              <ul className="chip-list" data-testid="not-reviewed-list">
                {monthStats.notReviewedEmployees.map((emp) => (
                  <li key={emp.id}>
                    <button
                      type="button"
                      className="employee-chip"
                      aria-pressed={employeeId === emp.id}
                      onClick={() => handleSelectUnreviewed(emp.id)}
                    >
                      {emp.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="card" aria-label="HR assistant">
          <h2>HR Assistant</h2>
          <p className="muted-text">
            Ask a question about team reviews. Facts are computed directly from review records first.
          </p>

          <div className="btn-row" style={{ marginBottom: '0.75rem' }}>
            {HR_SAMPLE_QUESTIONS.map((sample) => (
              <button
                key={sample}
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => handleAskHr(sample)}
                disabled={hrLoading || hrCooldown.isCoolingDown}
              >
                {sample}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskHr();
            }}
            className="form-grid"
            noValidate
          >
            <div className="field">
              <label htmlFor="hr-question-input" className="field-label">
                Ask HR Assistant
              </label>
              <input
                id="hr-question-input"
                type="text"
                className={`input ${hrQuestionError ? 'input-error' : ''}`}
                value={hrQuestion}
                maxLength={300}
                placeholder="e.g. Who hasn't been reviewed this month?"
                onChange={(e) => {
                  setHrQuestion(e.target.value);
                  setHrQuestionError('');
                }}
              />
              {hrQuestionError && (
                <span className="error-text" role="alert">
                  {hrQuestionError}
                </span>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={hrLoading || hrCooldown.isCoolingDown}
            >
              {hrLoading ? 'Analyzing facts...' : 'Ask HR Assistant'}
            </button>
          </form>

          {hrError && (
            <div className="ai-panel ai-panel-error" role="alert">
              <p>{hrError}</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleAskHr()}
                disabled={hrLoading || hrCooldown.isCoolingDown}
              >
                Retry
              </button>
            </div>
          )}

          {hrAnswer && !hrError && (
            <div className="ai-panel" aria-live="polite">
              <strong>HR Assistant Answer</strong>
              <p style={{ marginTop: '0.4rem', marginBottom: 0 }}>{hrAnswer}</p>
            </div>
          )}
        </section>
      </aside>

      <ConfirmDialog
        open={Boolean(confirmPayload)}
        title="Existing review found"
        message={
          confirmPayload
            ? `A review for ${selectedEmployeeObj?.name || confirmPayload.employee_id} in ${
                confirmPayload.month
              } already exists. Do you want to update it with your new scores and comment?`
            : ''
        }
        confirmLabel="Confirm Update"
        isBusy={isSaving}
        onCancel={() => setConfirmPayload(null)}
        onConfirm={() => confirmPayload && executeSave(confirmPayload, true)}
      />
    </div>
  );
}

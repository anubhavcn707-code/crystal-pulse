import React, { useCallback, useEffect, useState } from 'react';
import { fetchEmployeeReviews } from '../services/reviewsService.js';
import { getCachedTrendSummary, summarizeEmployeeTrend } from '../services/aiService.js';
import { sortReviewsNewestFirst } from '../utils/analytics.js';
import { calculateAverage } from '../utils/validation.js';
import { useCooldown } from '../hooks/useCooldown.js';
import { TrendChart } from './TrendChart.jsx';

function formatTimestamp(isoString) {
  if (!isoString) return 'Just now';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function EmployeeDashboard({ user, onToast }) {
  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [aiSummary, setAiSummary] = useState('');
  const [aiFromCache, setAiFromCache] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const { isCoolingDown, triggerCooldown } = useCooldown(2000);

  const loadReviews = useCallback(async () => {
    if (!user || user.role !== 'employee') return;
    setIsLoading(true);
    setLoadError('');
    try {
      const rows = await fetchEmployeeReviews(user.id, user);
      const sorted = sortReviewsNewestFirst(rows);
      setReviews(sorted);

      const cached = getCachedTrendSummary(user.id, sorted.slice(0, 3));
      if (cached) {
        setAiSummary(cached);
        setAiFromCache(true);
      } else {
        setAiSummary('');
        setAiFromCache(false);
      }
    } catch (err) {
      const msg = err?.message || 'Unable to load your performance reviews.';
      setLoadError(msg);
      onToast?.(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [user, onToast]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  if (!user || user.role !== 'employee') {
    return (
      <section className="card" role="alert">
        <h2>Access Denied</h2>
        <p className="muted-text">Employee dashboard is restricted to employee profiles.</p>
      </section>
    );
  }

  async function handleSummarize() {
    if (reviews.length === 0 || aiLoading || isCoolingDown) return;
    triggerCooldown();
    setAiLoading(true);
    setAiError('');
    try {
      const result = await summarizeEmployeeTrend(user.id, reviews);
      setAiSummary(result.summary);
      setAiFromCache(result.cached);
    } catch (err) {
      setAiError(err?.message || 'Unable to generate summary right now.');
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="timeline-head">
          <div>
            <h1>My Performance Check-Ins</h1>
            <p className="muted-text">
              {user.name} · {user.title} ({user.department})
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSummarize}
            disabled={isLoading || reviews.length === 0 || aiLoading || isCoolingDown}
          >
            {aiLoading ? 'Summarising...' : 'Summarise my last 3 months'}
          </button>
        </div>

        {aiError && (
          <div className="ai-panel ai-panel-error" role="alert">
            <p>{aiError}</p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleSummarize}
              disabled={aiLoading || isCoolingDown}
            >
              Retry
            </button>
          </div>
        )}

        {aiSummary && !aiError && (
          <div className="ai-panel" aria-live="polite">
            <div className="review-row-head">
              <strong>AI 3-Month Trend Summary</strong>
              {aiFromCache && <span className="badge badge-success">Cached</span>}
            </div>
            <p style={{ marginTop: '0.5rem', marginBottom: 0 }}>{aiSummary}</p>
          </div>
        )}
      </section>

      {isLoading ? (
        <section className="card stack" aria-busy="true" aria-label="Loading your reviews">
          <div className="skeleton" style={{ height: '24px', width: '40%' }} />
          <div className="skeleton" style={{ height: '140px', width: '100%' }} />
          <div className="skeleton" style={{ height: '110px', width: '100%' }} />
        </section>
      ) : loadError ? (
        <section className="card" role="alert">
          <h2>Could not load reviews</h2>
          <p className="error-text">{loadError}</p>
          <button type="button" className="btn btn-secondary" onClick={loadReviews}>
            Retry
          </button>
        </section>
      ) : reviews.length === 0 ? (
        <section className="card" data-testid="empty-reviews-state">
          <h2>No check-ins yet</h2>
          <p className="muted-text">
            You do not have any monthly performance reviews recorded yet. Once your manager submits
            your first monthly check-in, your scores, trend chart, and feedback timeline will appear
            here.
          </p>
        </section>
      ) : (
        <>
          <section className="card">
            <h2>Overall Score Trend</h2>
            <p className="muted-text">Monthly average across Output Quality, Attendance, and Teamwork (1–5 scale).</p>
            <TrendChart reviews={reviews} />
          </section>

          <section className="card">
            <h2>Review Timeline</h2>
            <ol className="timeline" aria-label="Performance review timeline">
              {reviews.map((review) => {
                const average = calculateAverage(review);
                return (
                  <li key={review.id || `${review.employee_id}-${review.month}`} className="timeline-item">
                    <div className="timeline-head">
                      <div>
                        <h3>{review.month}</h3>
                        <span className="muted-text">
                          Submitted {formatTimestamp(review.created_at)}
                        </span>
                      </div>
                      <span
                        className={`badge ${
                          average >= 4
                            ? 'badge-success'
                            : average <= 2.5
                              ? 'badge-danger'
                              : 'badge-warning'
                        }`}
                      >
                        Average: {average.toFixed(1)} / 5
                      </span>
                    </div>

                    <div className="score-pills">
                      <span className="score-pill">Output Quality: {review.output_quality}/5</span>
                      <span className="score-pill">Attendance: {review.attendance}/5</span>
                      <span className="score-pill">Teamwork: {review.teamwork}/5</span>
                    </div>

                    <p style={{ marginBottom: 0 }}>{review.comment}</p>
                  </li>
                );
              })}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}

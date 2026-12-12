import React, { useId, useRef } from 'react';

const SCORES = [1, 2, 3, 4, 5];

export function ScoreSelector({ label, value, onChange, error }) {
  const headingId = useId();
  const errorId = useId();
  const buttonRefs = useRef([]);

  function handleKeyDown(event, index) {
    let nextIndex = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % SCORES.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + SCORES.length) % SCORES.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = SCORES.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      onChange(SCORES[nextIndex]);
      buttonRefs.current[nextIndex]?.focus();
    }
  }

  return (
    <div className="field">
      <div className="field-meta">
        <span id={headingId} className="field-label">
          {label}
        </span>
        <span>{value ? `${value} / 5` : 'Select 1–5'}</span>
      </div>

      <div
        role="radiogroup"
        aria-labelledby={headingId}
        aria-describedby={error ? errorId : undefined}
        className="score-group"
      >
        {SCORES.map((score, idx) => {
          const checked = value === score;
          return (
            <button
              key={score}
              ref={(el) => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`${label} ${score} out of 5`}
              className="score-btn"
              onClick={() => onChange(score)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              {score}
            </button>
          );
        })}
      </div>

      {error && (
        <span id={errorId} className="error-text" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

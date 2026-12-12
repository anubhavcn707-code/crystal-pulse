import React from 'react';
import { sortReviewsChronological } from '../utils/analytics.js';
import { calculateAverage } from '../utils/validation.js';

export function TrendChart({ reviews }) {
  const chronological = sortReviewsChronological(reviews);
  if (chronological.length === 0) {
    return null;
  }

  const width = 440;
  const height = 160;
  const padLeft = 36;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const points = chronological.map((review, index) => {
    const avg = calculateAverage(review);
    const x =
      chronological.length === 1
        ? padLeft + plotW / 2
        : padLeft + (index / (chronological.length - 1)) * plotW;
    // Scale 1..5 to plotH
    const y = padTop + ((5 - avg) / 4) * plotH;
    return {
      month: review.month,
      avg,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10
    };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const yTicks = [5, 3, 1];

  return (
    <div className="chart-wrap">
      <svg
        className="chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Monthly overall score trend across ${points.length} months`}
      >
        <title>Overall Score Trend</title>
        {yTicks.map((tick) => {
          const y = padTop + ((5 - tick) / 4) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="var(--color-border)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--color-text-muted)"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
        )}

        {points.map((p) => (
          <g key={p.month}>
            <circle
              cx={p.x}
              cy={p.y}
              r="5.5"
              fill="var(--color-primary)"
              stroke="var(--color-surface)"
              strokeWidth="2"
            />
            <text
              x={p.x}
              y={p.y - 10}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="var(--color-text)"
            >
              {p.avg.toFixed(1)}
            </text>
            <text
              x={p.x}
              y={height - 10}
              textAnchor="middle"
              fontSize="11"
              fill="var(--color-text-muted)"
            >
              {p.month}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

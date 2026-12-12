import { EMPLOYEES, getEmployeeById } from '../data/directory.js';
import { calculateAverage } from './validation.js';

export function roundOneDecimal(value) {
  return Math.round(value * 10) / 10;
}

export function sortReviewsNewestFirst(reviews) {
  return [...(reviews || [])].sort((a, b) => {
    if (a.month !== b.month) {
      return a.month < b.month ? 1 : -1;
    }
    const timeA = a.created_at ? Date.parse(a.created_at) : 0;
    const timeB = b.created_at ? Date.parse(b.created_at) : 0;
    return timeB - timeA;
  });
}

export function sortReviewsChronological(reviews) {
  return [...(reviews || [])].sort((a, b) => {
    if (a.month !== b.month) {
      return a.month > b.month ? 1 : -1;
    }
    const timeA = a.created_at ? Date.parse(a.created_at) : 0;
    const timeB = b.created_at ? Date.parse(b.created_at) : 0;
    return timeA - timeB;
  });
}

/**
 * Computes monthly progress ("X of 20 reviewed this month"),
 * the list of not-yet-reviewed employees, and per-dimension team averages.
 */
export function getMonthStats(reviews, month) {
  const monthReviews = (reviews || []).filter((r) => r.month === month);
  const reviewedIds = new Set();

  for (const review of monthReviews) {
    if (getEmployeeById(review.employee_id)) {
      reviewedIds.add(review.employee_id);
    }
  }

  const notReviewedEmployees = EMPLOYEES.filter((emp) => !reviewedIds.has(emp.id));
  const reviewedCount = reviewedIds.size;
  const totalEmployees = EMPLOYEES.length;

  if (monthReviews.length === 0) {
    return {
      month,
      reviewedCount: 0,
      totalEmployees,
      notReviewedEmployees,
      monthReviews: [],
      averages: {
        output_quality: null,
        attendance: null,
        teamwork: null,
        overall: null
      }
    };
  }

  const totals = monthReviews.reduce(
    (acc, r) => {
      acc.output_quality += r.output_quality;
      acc.attendance += r.attendance;
      acc.teamwork += r.teamwork;
      return acc;
    },
    { output_quality: 0, attendance: 0, teamwork: 0 }
  );

  const count = monthReviews.length;
  const outputAvg = roundOneDecimal(totals.output_quality / count);
  const attendanceAvg = roundOneDecimal(totals.attendance / count);
  const teamworkAvg = roundOneDecimal(totals.teamwork / count);
  const overallAvg = roundOneDecimal(
    (totals.output_quality + totals.attendance + totals.teamwork) / (count * 3)
  );

  return {
    month,
    reviewedCount,
    totalEmployees,
    notReviewedEmployees,
    monthReviews: sortReviewsNewestFirst(monthReviews),
    averages: {
      output_quality: outputAvg,
      attendance: attendanceAvg,
      teamwork: teamworkAvg,
      overall: overallAvg
    }
  };
}

/**
 * Computes deterministic, verifiable HR facts from review records for the HR assistant.
 * The AI receives only these computed facts to phrase an answer—never raw guessing.
 */
export function computeHrFacts(reviews, targetMonth) {
  const monthStats = getMonthStats(reviews, targetMonth);
  const byEmployee = new Map();

  for (const review of reviews || []) {
    if (!byEmployee.has(review.employee_id)) {
      byEmployee.set(review.employee_id, []);
    }
    byEmployee.get(review.employee_id).push(review);
  }

  const employeeTrends = [];
  for (const [employeeId, empReviews] of byEmployee.entries()) {
    const emp = getEmployeeById(employeeId);
    if (!emp) continue;
    const chrono = sortReviewsChronological(empReviews);
    const first = chrono[0];
    const latest = chrono[chrono.length - 1];
    const firstAvg = calculateAverage(first);
    const latestAvg = calculateAverage(latest);
    const delta = chrono.length >= 2 ? roundOneDecimal(latestAvg - firstAvg) : 0;

    employeeTrends.push({
      employee_id: emp.id,
      name: emp.name,
      department: emp.department,
      review_count: chrono.length,
      first_month: first.month,
      first_average: firstAvg,
      latest_month: latest.month,
      latest_average: latestAvg,
      overall_change: delta
    });
  }

  const multiMonthTrends = employeeTrends.filter((t) => t.review_count >= 2);
  const sortedByImprovement = [...multiMonthTrends].sort(
    (a, b) => b.overall_change - a.overall_change
  );
  const sortedByDecline = [...multiMonthTrends].sort(
    (a, b) => a.overall_change - b.overall_change
  );

  const mostImproved =
    sortedByImprovement.length > 0 && sortedByImprovement[0].overall_change > 0
      ? sortedByImprovement.filter(
          (t) => t.overall_change === sortedByImprovement[0].overall_change
        )
      : [];

  const mostDeclined =
    sortedByDecline.length > 0 && sortedByDecline[0].overall_change < 0
      ? sortedByDecline.filter((t) => t.overall_change === sortedByDecline[0].overall_change)
      : [];

  const needsAttention = monthStats.monthReviews
    .map((r) => {
      const emp = getEmployeeById(r.employee_id);
      return {
        employee_id: r.employee_id,
        name: emp ? emp.name : r.employee_id,
        month: r.month,
        average: calculateAverage(r)
      };
    })
    .filter((item) => item.average <= 2.5);

  const reviewedThisMonth = monthStats.monthReviews.map((r) => {
    const emp = getEmployeeById(r.employee_id);
    return {
      employee_id: r.employee_id,
      name: emp ? emp.name : r.employee_id,
      average: calculateAverage(r),
      output_quality: r.output_quality,
      attendance: r.attendance,
      teamwork: r.teamwork
    };
  });

  return {
    target_month: targetMonth,
    total_employees: monthStats.totalEmployees,
    reviewed_this_month_count: monthStats.reviewedCount,
    not_reviewed_this_month_count: monthStats.notReviewedEmployees.length,
    not_reviewed_this_month: monthStats.notReviewedEmployees.map((e) => ({
      id: e.id,
      name: e.name,
      department: e.department
    })),
    reviewed_this_month: reviewedThisMonth,
    team_averages_this_month: monthStats.averages,
    most_improved: mostImproved,
    most_declined: mostDeclined,
    needs_improvement_attention: needsAttention,
    employee_trends: employeeTrends
  };
}


export function checkLateness(
  dueAt: string,
  submittedAt: string,
  policy: {
    late_penalty_percent_per_day: number;
    hard_cutoff_at: string | null;
  }
): { allowed: boolean; penalty_percent: number } {

  const due = Date.parse(dueAt);
  const submitted = Date.parse(submittedAt);

  // 1. Validate due date and submission date
  if (Number.isNaN(due) || Number.isNaN(submitted)) {
    throw new Error('Invalid due date or submission date');
  }

  const dailyPenalty = policy.late_penalty_percent_per_day;

  if (
    !Number.isFinite(dailyPenalty) ||
    dailyPenalty < 0 ||
    dailyPenalty > 100
  ) {
    throw new Error('Late penalty must be between 0 and 100');
  }

  // 3. Validate hard cutoff date
  let hardCutoff: number | null = null;

  if (policy.hard_cutoff_at !== null) {
    hardCutoff = Date.parse(policy.hard_cutoff_at);

    if (Number.isNaN(hardCutoff)) {
      throw new Error('Invalid hard cutoff date');
    }

    // Reject submission at or after hard cutoff
    if (submitted >= hardCutoff) {
      return {
        allowed: false,
        penalty_percent: 0
      };
    }
  }

  
  if (submitted <= due) {
    return {
      allowed: true,
      penalty_percent: 0
    };
  }

  // 5. Calculate late days
  const days = Math.ceil(
    (submitted - due) / 86400000
  );


  const penalty = Math.min(
    100,
    days * dailyPenalty
  );

  // 
  return {
    allowed: true,
    penalty_percent: penalty
  };
}

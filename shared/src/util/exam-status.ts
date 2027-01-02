
export type ExamStatus = 'Upcoming' | 'Open' | 'Closed';

export function getExamStatus(
  startsAt: string | null,
  endsAt: string | null,
  now: number = Date.now(),
): ExamStatus {
  if (startsAt !== null && now < Date.parse(startsAt)) {
    return 'Upcoming';
  }

  if (endsAt !== null && now >= Date.parse(endsAt)) {
    return 'Closed';
  }

  return 'Open';
}

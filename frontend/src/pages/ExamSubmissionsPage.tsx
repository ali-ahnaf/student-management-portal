
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  SECTIONS,
  type ExamMissingRow,
  type ExamSubmissionRow,
  type Section,
  submissionSummary,
} from 'portal-shared';
import { api } from '../api';
import Select from '../components/Select';
import { parseUtc } from '../components/SessionStats';

const SECTION_OPTIONS = SECTIONS.map((s) => ({
  value: s,
  label: s,
}));

type SortBy = 'roll' | 'name' | 'score' | 'time';

const SORT_OPTIONS: { value: SortBy; label: string }[] = [
  { value: 'roll', label: 'Roll number (ascending)' },
  { value: 'name', label: 'Name (A-Z)' },
  { value: 'score', label: 'Score (highest first)' },
  { value: 'time', label: 'Submission time (newest first)' },
];

const formatSubmissionTime = (utc: string) =>
  parseUtc(utc).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });

export default function ExamSubmissionsPage() {
  const { id } = useParams();

  const [rows, setRows] = useState<ExamSubmissionRow[]>([]);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('roll');
  const [error, setError] = useState('');

  const [section, setSection] = useState<Section>(SECTIONS[0]);

  // null while the list for the chosen section is loading
  const [missing, setMissing] = useState<ExamMissingRow[] | null>(null);
  const [missingError, setMissingError] = useState('');

  useEffect(() => {
    // Ignore a slow reply for a section that is no longer selected.
    let stale = false;

    setMissing(null);
    setMissingError('');

    api
      .getExamMissing(Number(id), section)
      .then((data) => !stale && setMissing(data))
      .catch((err: Error) => !stale && setMissingError(err.message));

    return () => {
      stale = true;
    };
  }, [id, section]);

  useEffect(() => {
    api
      .getExamSubmissions(Number(id))
      .then(setRows)
      .catch((err: Error) => setError(err.message));
  }, [id]);

  const query = search.trim().toLowerCase();

  const visible = rows
    .filter((r) => r.roll_number.toLowerCase().includes(query))
    .sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);

        case 'score':
          return b.score - a.score;

        case 'time':
          return (
            parseUtc(b.submitted_at).getTime() -
            parseUtc(a.submitted_at).getTime()
          );

        case 'roll':
        default:
          return a.roll_number.localeCompare(
            b.roll_number,
            undefined,
            { numeric: true }
          );
      }
    });

  const summary = submissionSummary(rows);

  return (
    <div className="page">
      <h1>Submissions</h1>

      <p>
        <Link to="/exams">Back to exams</Link>
      </p>

      <p>
        <Link to={`/exams/${id}/analysis`}>
          Item analysis
        </Link>
      </p>

      {error && <p className="error">{error}</p>}

      <div className="card" aria-label="Submission summary">
        <p><strong>Submission summary</strong></p>
        <p className="meta">
          Count: {summary.count} · Average:{' '}
          {summary.average === null ? '—' : `${summary.average.toFixed(2)} marks`} ·
          Highest:{' '}
          {summary.highest === null ? '—' : `${summary.highest} marks`} · Lowest:{' '}
          {summary.lowest === null ? '—' : `${summary.lowest} marks`}
        </p>
      </div>

      <div className="card">
        <div className="history-filter">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by roll number"
            aria-label="Search by roll number"
          />

          <Select
            value={sortBy}
            onChange={setSortBy}
            options={SORT_OPTIONS}
            label="Sort submissions by"
          />
        </div>

        <ul className="list">
          {visible.map((r) => (
            <li key={r.roll_number}>
              <strong>{r.roll_number}</strong>

              <span className="meta">{r.name}</span>

              <span className="meta spacer">
                {r.score} marks
              </span>

              <span className="meta">
                Submitted: {formatSubmissionTime(r.submitted_at)}
              </span>
            </li>
          ))}
        </ul>

        {!visible.length && !error && (
          <p className="empty">No submissions found.</p>
        )}
      </div>

      <div className="card">
        <h2>Not submitted</h2>

        <div className="history-filter">
          <Select
            value={section}
            onChange={setSection}
            options={SECTION_OPTIONS}
            label="Section"
          />
        </div>

        {missingError && (
          <p className="error">{missingError}</p>
        )}

        {!missing && !missingError && <p>Loading...</p>}

        <ul className="list">
          {missing?.map((s) => (
            <li key={s.roll_number}>
              <strong>{s.roll_number}</strong>
              <span className="meta">{s.name}</span>
            </li>
          ))}
        </ul>

        {missing?.length === 0 && (
          <p className="empty">
            No students are missing a submission.
          </p>
        )}
      </div>
    </div>
  );
}
import React, { useEffect, useState } from 'react';
import type { AttendanceStatus, MeResponse } from 'portal-shared';
import { api } from '../api';
import SessionStats from '../components/SessionStats';

const LAST_ROLL_KEY = 'attendance-last-roll';
const LOAD_TIMEOUT_MS = 10_000;

function readLastRoll() {
  try {
    return localStorage.getItem(LAST_ROLL_KEY) ?? '';
  } catch {
    // Browsers can block storage. The page must still work without it.
    return '';
  }
}

function saveLastRoll(roll: string) {
  try {
    localStorage.setItem(LAST_ROLL_KEY, roll);
  } catch {
    // Attendance is already marked, so a storage failure must not look like an error.
  }
}

export default function AttendancePage() {
  const [status, setStatus] = useState<AttendanceStatus | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [lastRoll, setLastRoll] = useState(readLastRoll);
  const [submitting, setSubmitting] = useState(false);
  const loaded = status !== null && me !== null;

  useEffect(() => {
    // A late failure from an earlier attempt must not replace the result of a retry.
    let stale = false;

    api.me().then(setMe).catch((err: Error) => {
      if (!stale) setLoadError(err.message);
    });

    const loadStatus = () => api.attendanceStatus()
      .then((next) => {
        setStatus(next);
        setStatusError('');
      })
      .catch((err: Error) => {
        if (!stale) setStatusError(err.message);
      });

    loadStatus();
    const id = setInterval(loadStatus, 5000);

    return () => {
      stale = true;
      clearInterval(id);
    };
  }, [attempt]);

  useEffect(() => {
    if (loaded) return;

    const id = setTimeout(() => {
      setLoadError((current) => current || 'The server is taking too long to respond.');
    }, LOAD_TIMEOUT_MS);

    return () => clearTimeout(id);
  }, [attempt, loaded]);

  function retry() {
    setLoadError('');
    setStatusError('');
    setAttempt((n) => n + 1);
  }

  async function handleSubmit() {
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      const res = await api.markAttendance();
      saveLastRoll(res.roll_number);
      setLastRoll(res.roll_number);
      setMessage(`Attendance marked for roll ${res.roll_number}. You earned ${res.marks} marks.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!status || !me) {
    const failure = statusError || loadError;

    return (
      <div className="centered-card">
        {failure ? (
          <>
            <p className="error" role="alert">{failure}</p>
            <button type="button" onClick={retry}>Retry</button>
          </>
        ) : (
          <p>Loading...</p>
        )}
      </div>
    );
  }

  const shownError = error || statusError;

  return (
    <div className="centered-card">
      <h1>CSE 3100 — Attendance</h1>
      {me.student && <p>{me.student.name}</p>}
      {lastRoll && <p>Last roll number used on this device: {lastRoll}</p>}
      {status.active ? (
        <>
          <p>Section {status.section} — session is active ({status.max_marks} marks)</p>
          <SessionStats
            startedAt={status.started_at}
            expiresAt={status.expires_at}
            present={status.present_count}
            total={status.total_students}
          />
          <button type="button" onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Marking...' : 'Mark present'}
          </button>
          {message && <p className="success">{message}</p>}
        </>
      ) : (
        <p>No attendance session is running right now.</p>
      )}
      {shownError && <p className="error">{shownError}</p>}
    </div>
  );
}

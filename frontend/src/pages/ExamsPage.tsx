import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { gradingChanged,getExamStatus, type Exam, type ExamListItem, type Question } from 'portal-shared';
import { api } from '../api';
import ExamQuestionEditor, { emptyQuestion } from '../components/ExamQuestionEditor';
import CopyLinkButton from '../components/CopyLinkButton';
import { fmtDateTime } from '../dateTime';

// datetime-local values have no offset; new Date() reads them as the browser's local time.

const toIso = (local: string) => (local ? new Date(local).toISOString() : '');
const toLocal = (iso: string | null) => {
  if (iso === null) return '';

  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

// Preserve the exact stored timestamp if its minute-level input was not edited.
const editedTime = (local: string, original: string | null) => local === toLocal(original) ? original : toIso(local);

const EXAM_DRAFT_STORAGE_KEY = 'exam-creation-draft';

interface ExamDraft {
  title: string;
  questions: Question[];
  startsAt: string;
  endsAt: string;
  story: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isQuestion(value: unknown): value is Question {
  if (!isRecord(value) || typeof value.question !== 'string' || typeof value.marks !== 'number' || !Number.isFinite(value.marks)) {
    return false;
  }

  if (value.type === 'single') {
    return isStringArray(value.options) && typeof value.answer === 'number';
  }

  if (value.type === 'multiple') {
    return isStringArray(value.options) && Array.isArray(value.answers) && value.answers.every((answer) => typeof answer === 'number');
  }

  return value.type === 'short' && isStringArray(value.accepted);
}

function isExamDraft(value: unknown): value is ExamDraft {
  return isRecord(value)
    && typeof value.title === 'string'
    && Array.isArray(value.questions)
    && value.questions.length > 0
    && value.questions.every(isQuestion)
    && typeof value.startsAt === 'string'
    && typeof value.endsAt === 'string'
    && typeof value.story === 'string';
}

function readExamDraft(): ExamDraft | null {
  const raw = window.localStorage.getItem(EXAM_DRAFT_STORAGE_KEY);
  if (raw === null) return null;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    window.localStorage.removeItem(EXAM_DRAFT_STORAGE_KEY);
    return null;
  }

  if (!isExamDraft(value)) {
    window.localStorage.removeItem(EXAM_DRAFT_STORAGE_KEY);
    return null;
  }

  return value;
}

export default function ExamsPage() {
  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [editing, setEditing] = useState<Exam | null>(null);
  const [restoredDraft] = useState(readExamDraft);
  const [hasDraft, setHasDraft] = useState(restoredDraft !== null);
  const [title, setTitle] = useState(restoredDraft?.title ?? '');
  const [questions, setQuestions] = useState<Question[]>(restoredDraft?.questions ?? [emptyQuestion()]);
  const [startsAt, setStartsAt] = useState(restoredDraft?.startsAt ?? '');
  const [endsAt, setEndsAt] = useState(restoredDraft?.endsAt ?? '');
  const [story, setStory] = useState(restoredDraft?.story ?? '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const regradeRef = useRef<HTMLDialogElement>(null);
  const regradeCancelRef = useRef<HTMLButtonElement>(null);
  const locked = editing !== null && (editing.starts_at === null || Date.parse(editing.starts_at) <= now);
  const submissionCount = editing ? (exams.find((x) => x.id === editing.id)?.submission_count ?? 0) : 0;

  useEffect(() => {
    if (editing) return;

    const hasFormContent = Boolean(title || startsAt || endsAt || story)
      || JSON.stringify(questions) !== JSON.stringify([emptyQuestion()]);
    if (!hasDraft && !hasFormContent) return;

    window.localStorage.setItem(EXAM_DRAFT_STORAGE_KEY, JSON.stringify({
      title, questions, startsAt, endsAt, story,
    }));
    if (!hasDraft) setHasDraft(true);
  }, [editing, hasDraft, title, questions, startsAt, endsAt, story]);

  function load() {
    api.getExams().then(setExams).catch((err: Error) => setError(err.message));
  }
  useEffect(load, []);
  useEffect(() => {
   // if (!editing) return;

    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function reset() {
    setEditing(null);
    setTitle('');
    setQuestions([emptyQuestion()]);
    setStartsAt('');
    setEndsAt('');
    setStory('');
    setError('');
  }

  function clearDraft() {
    window.localStorage.removeItem(EXAM_DRAFT_STORAGE_KEY);
    setHasDraft(false);
  }

  function discardDraft() {
    clearDraft();
    reset();
  }

  async function edit(id: number) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const [exam, list] = await Promise.all([api.getExam(id), api.getExams()]);
      setExams(list);
      setEditing(exam);
      setNow(Date.now());
      setTitle(exam.title);
      setQuestions(exam.questions);
      setStartsAt(toLocal(exam.starts_at));
      setEndsAt(toLocal(exam.ends_at));
      setStory(exam.story ?? '');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function useAsCopy(id: number) {
    setNotice('');
    setError('');
    setBusy(true);
    try {
      const exam = await api.getExam(id);
      reset();
      setQuestions(exam.questions);
      setStory(exam.story ?? '');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitSave() {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (editing) {
        const result = await api.updateExam(editing.id, {
          title, questions, story: story || null,
          starts_at: editedTime(startsAt, editing.starts_at),
          ends_at: editedTime(endsAt, editing.ends_at),
        });
        if (result.regraded > 0) {
          setNotice(`Regraded ${result.regraded} ${result.regraded === 1 ? 'submission' : 'submissions'}.`);
        }
      } else {
        await api.createExam(title, questions, toIso(startsAt), toIso(endsAt), story || null);
        clearDraft();
      }
      reset();
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();

    if (busy) return;

    const invalidIndex = questions.findIndex((q) =>
      q.type === 'short' && (q.accepted.length === 0 || q.accepted.some((answer) => !answer.trim())),
    );

    if (invalidIndex !== -1) {
      setNotice('');
      setError(`Question ${invalidIndex + 1} needs at least one accepted answer. Fill in or remove any blank answers.`);

      return;
    }

    if (editing && submissionCount > 0 && editing.questions.length === questions.length) {
      const validMarks = questions.every((q) => Number.isFinite(q.marks) && q.marks > 0);
      if (validMarks && gradingChanged(editing.questions, questions)) {
        regradeRef.current?.showModal();
        regradeCancelRef.current?.focus();
        return;
      }
    }

    await submitSave();
  }

  async function confirmRegrade() {
    regradeRef.current?.close();
    await submitSave();
  }

  return (
    <div className="page">
      <h1>Exams</h1>
      <form onSubmit={save} noValidate>
        <h2>{editing ? 'Edit exam' : 'Create exam'}</h2>
        {locked && <p role="status">This exam has started. Question count, option count and times are locked. Changing answers or marks will regrade existing submissions.</p>}
        <fieldset className="exam-form-fields" disabled={busy}>
          <div className="exam-details">
            <label className="field">
              <span className="field-label">Exam title</span>
              <input placeholder="Exam title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="field">
              <span className="field-label">Opens at</span>
              <input type="datetime-local" disabled={locked} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            </label>
            <label className="field">
              <span className="field-label">Closes at</span>
              <input type="datetime-local" disabled={locked} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </label>
          </div>
          <ExamQuestionEditor questions={questions} onChange={setQuestions} locked={locked} />
          <textarea
            rows={6}
            placeholder="Story in markdown (optional), shown beside the questions"
            aria-label="Story in markdown"
            value={story}
            onChange={(e) => setStory(e.target.value)}
          />
          <div className="exam-editor-actions">
            <button type="submit">{editing ? 'Save Changes' : 'Create Exam'}</button>
            {editing && <button type="button" className="btn-ghost" onClick={reset}>Cancel</button>}
            {!editing && hasDraft && <button type="button" className="btn-ghost" onClick={discardDraft}>Discard draft</button>}
          </div>
        </fieldset>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}

      <dialog ref={regradeRef} aria-labelledby="regrade-title" className="modal" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <h2 id="regrade-title">Confirm regrading</h2>
        <p>Saving changes to answers or marks will regrade {submissionCount} {submissionCount === 1 ? 'submission' : 'submissions'}.</p>
        <div className="modal-actions">
          <button ref={regradeCancelRef} type="button" className="btn-ghost" onClick={() => regradeRef.current?.close()}>Cancel</button>
          <button type="button" onClick={confirmRegrade}>Save and regrade</button>
        </div>
      </dialog>

      <div className="card">
        <h2>Existing exams</h2>
        <ul className="list">
          {exams.map((e) => (
            <li key={e.id}>
              <strong>{e.title}</strong>
              <span className="meta">{getExamStatus(e.starts_at, e.ends_at, now)}</span>
              <span className="meta">{e.submission_count} submissions</span>
              {e.starts_at && e.ends_at && <span className="meta">{fmtDateTime(e.starts_at)} to {fmtDateTime(e.ends_at)}</span>}
              <code>/exam/{e.share_token}</code>
              <CopyLinkButton shareToken={e.share_token} />
              <button type="button" className="btn-ghost spacer" disabled={busy} onClick={() => edit(e.id)}>Edit</button>
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => useAsCopy(e.id)}>Use as copy</button>
              <Link className="btn-ghost export-link" to={`/exams/${e.id}/submissions`}>View submissions</Link>
              <a className="btn-ghost export-link" href={`/api/exams/${e.id}/export`} download>Export</a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

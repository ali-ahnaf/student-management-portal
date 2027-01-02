import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { SECTIONS, type Section, type Student, type StudentInput } from 'portal-shared';
import { api } from '../api';
import Select from '../components/Select';
import { parseBulkStudents } from '../studentImport';

const SECTION_OPTIONS = SECTIONS.map((s) => ({ value: s, label: s }));

export default function StudentsPage() {
  const [section, setSection] = useState<Section>(SECTIONS[0]);
  const [students, setStudents] = useState<Student[]>([]);
  type SortKey = 'roll_number' | 'email' | 'name';

const [sortKey, setSortKey] = useState<SortKey | null>(null);
const [sortDirection, setSortDirection] = useState<
  'ascending' | 'descending'
>('ascending');

function handleSort(key: SortKey) {
  if (sortKey === key) {
    setSortDirection((prev) =>
      prev === 'ascending' ? 'descending' : 'ascending'
    );
  } else {
    setSortKey(key);
    setSortDirection('ascending');
  }
}

function getSortIcon(key: SortKey) {
  if (sortKey !== key) return '↕';
  return sortDirection === 'ascending' ? '↑' : '↓';
}
  const [rollNumber, setRollNumber] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formSection, setFormSection] = useState<Section>(SECTIONS[0]);
  const [query, setQuery] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [error, setError] = useState('');
  const addRef = useRef<HTMLDialogElement>(null);
  const bulkRef = useRef<HTMLDialogElement>(null);
  const deleteRef = useRef<HTMLDialogElement>(null);
  const rollRef = useRef<HTMLInputElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const bulkTextRef = useRef<HTMLTextAreaElement>(null);
  const [toDelete, setToDelete] = useState<Student | null>(null);

  function load() {
    api.getStudents(section).then(setStudents).catch((err: Error) => setError(err.message));
  }

  useEffect(load, [section]);

  function openForm(student?: Student) {
    setError('');
    setEditingId(student ? student.id : null);
    setFormSection(student ? student.section : section);
    setRollNumber(student ? student.roll_number : '');
    setName(student ? student.name : '');
    setEmail(student?.email || '');
    addRef.current?.showModal();
    rollRef.current?.focus();
  }

  async function saveStudent(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      if (editingId) await api.updateStudent(editingId, { roll_number: rollNumber, name, email, section: formSection });
      else await api.addStudent({ roll_number: rollNumber, name, email, section: formSection });
      addRef.current?.close();
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setError('');
    try {
      await api.deleteStudent(toDelete.id);
      deleteRef.current?.close();
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function addBulk(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const list: StudentInput[] = parsedRows.map((row) => ({
        roll_number: row.roll_number,
        name: row.name,
        email: row.email,
        section: row.section as Section, // invalid sections are rejected by the backend
      }));
      await api.bulkAddStudents(list);
      setBulkText('');
      bulkRef.current?.close();
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const search = query.trim().toLowerCase();

  const shown = students.filter((s) =>
    [s.roll_number, s.name, s.email ?? ''].some((value) =>
      value.toLowerCase().includes(search)
    ),
  );
  
  if (sortKey) {
    shown.sort((a, b) => {
      const valueA = a[sortKey] ?? '';
      const valueB = b[sortKey] ?? '';
  
      const result = valueA.localeCompare(valueB, undefined, {
        numeric: true,
        sensitivity: 'base',
      });
  
      return sortDirection === 'ascending' ? result : -result;
    });
  }
  const parsedRows = parseBulkStudents(bulkText);

  return (
    <div className="page">
      <h1>Students</h1>
      <Select value={section} onChange={setSection} options={SECTION_OPTIONS} label="Section" />

      <div className="toolbar">
        <input placeholder="Search by roll number, name or email" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="spacer" onClick={() => openForm()}>Add student</button>
        <button className="btn-ghost" onClick={() => { setError(''); bulkRef.current?.showModal();bulkTextRef.current?.focus(); }}>Bulk import</button>
      </div>
      {error && <p className="error">{error}</p>}

      <dialog ref={addRef} aria-labelledby="student-form-title" className="modal" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <form onSubmit={saveStudent}>
          <h2 id="student-form-title">{editingId ? 'Edit student' : 'Add student'}</h2>
          <input ref={rollRef} placeholder="Roll number" value={rollNumber} onChange={(e) => setRollNumber(e.target.value)} />
          <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <input type="email" placeholder="Email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Select value={formSection} onChange={setFormSection} options={SECTION_OPTIONS} label="Student section" />
          {error && <p className="error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={() => addRef.current?.close()}>Cancel</button>
            <button type="submit">{editingId ? 'Save' : 'Add'}</button>
          </div>
        </form>
      </dialog>

      <dialog ref={deleteRef} aria-labelledby="delete-title" className="modal" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <h2 id="delete-title">Delete student</h2>
        <p>Delete {toDelete?.roll_number} {toDelete?.name}? Their attendance and exam submissions are deleted too. This cannot be undone.</p>
        {error && <p className="error">{error}</p>}
        <div className="modal-actions">
          <button ref={deleteCancelRef} type="button" className="btn-ghost" onClick={() => deleteRef.current?.close()}>Cancel</button>
          <button type="button" onClick={confirmDelete}>Delete</button>
        </div>
      </dialog>

      <dialog ref={bulkRef} aria-labelledby="bulk-title" className="modal bulk-modal" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <form onSubmit={addBulk}>
          <h2 id="bulk-title">Bulk import</h2>
          <p className="meta">One per line: roll, section, email, name (email may be left empty)</p>
          <textarea ref={bulkTextRef} rows={6} value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={'21,A1,jane@example.com,Jane Doe\n22,B2,,John Smith'} />
          {parsedRows.length > 0 && (
            <div className="bulk-preview table-wrap">
              <table>
                <thead>
                  <tr><th>Line</th><th>Roll</th><th>Section</th><th>Email</th><th>Name</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {parsedRows.map((row) => (
                    <tr key={row.line} className={row.valid ? undefined : 'row-invalid'} aria-invalid={!row.valid || undefined}>
                      <td>{row.line}</td>
                      <td>{row.roll_number}</td>
                      <td>{row.section || '—'}</td>
                      <td>{row.email || '—'}</td>
                      <td>{row.name}</td>
                      <td>{row.valid ? 'Valid' : `Invalid: ${row.error}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {error && <p className="error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={() => bulkRef.current?.close()}>Cancel</button>
            <button type="submit">Import</button>
          </div>
        </form>
      </dialog>

      <div className="card">
      <h2>Roster ({section})</h2>
            <p className="meta">Showing {shown.length} of {students.length}</p>
      <div className="table-wrap">
        <table>
        <thead>
  <tr>
    <th
      scope="col"
      aria-sort={sortKey === 'roll_number' ? sortDirection : undefined}
    >
      <button
        type="button"
        className="btn-ghost"
        onClick={() => handleSort('roll_number')}
      >
        Roll <span aria-hidden="true">{getSortIcon('roll_number')}</span>
      </button>
    </th>

    <th
      scope="col"
      aria-sort={sortKey === 'email' ? sortDirection : undefined}
    >
      <button
        type="button"
        className="btn-ghost"
        onClick={() => handleSort('email')}
      >
        Email <span aria-hidden="true">{getSortIcon('email')}</span>
      </button>
    </th>

    <th
      scope="col"
      aria-sort={sortKey === 'name' ? sortDirection : undefined}
    >
      <button
        type="button"
        className="btn-ghost"
        onClick={() => handleSort('name')}
      >
        Name <span aria-hidden="true">{getSortIcon('name')}</span>
      </button>
    </th>

    <th></th>
  </tr>
</thead>
          <tbody>
            {shown.map((s) => (
              <tr key={s.id}>
                <td>{s.roll_number}</td>
                <td>{s.email || '—'}</td>
                <td>{s.name}</td>
                <td className="actions"><button className="btn-ghost" onClick={() => openForm(s)}>Edit</button>
                  <button className="btn-ghost" onClick={() => { setError(''); setToDelete(s); deleteRef.current?.showModal();deleteCancelRef.current?.focus(); }}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!shown.length && <p className="empty">No students found.</p>}
      </div>
    </div>
  );
}

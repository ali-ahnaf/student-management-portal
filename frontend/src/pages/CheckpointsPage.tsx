import React, { useEffect, useRef, useState, type FormEvent } from "react";
import type { CheckpointListItem } from "portal-shared";
import { api } from "../api";

interface RequestError extends Error {
  status?: number;
}

export default function CheckpointsPage() {
  const [checkpoints, setCheckpoints] = useState<CheckpointListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [toDelete, setToDelete] = useState<CheckpointListItem | null>(null);
  const [confirmRequired, setConfirmRequired] = useState(false);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const formRef = useRef<HTMLDialogElement>(null);
  const deleteRef = useRef<HTMLDialogElement>(null);

  async function load() {
    setLoading(true);
    setError("");

    try {
      const data = await api.getCheckpoints();
      setCheckpoints(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function openForm(checkpoint?: CheckpointListItem) {
    setFormError("");
    setEditingId(checkpoint?.id ?? null);
    setName(checkpoint?.name ?? "");
    formRef.current?.showModal();
  }

  async function saveCheckpoint(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    setSaving(true);

    try {
      if (editingId !== null) {
        await api.updateCheckpoint(editingId, name);
      } else {
        await api.createCheckpoint(name);
      }

      formRef.current?.close();
      await load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function openDelete(checkpoint: CheckpointListItem) {
    setToDelete(checkpoint);
    setDeleteError("");
    setConfirmRequired(false);
    deleteRef.current?.showModal();
  }

  async function confirmDelete(confirm = false) {
    if (!toDelete) return;

    setDeleting(true);
    setDeleteError("");

    try {
      await api.deleteCheckpoint(toDelete.id, confirm);
      deleteRef.current?.close();
      setToDelete(null);
      setConfirmRequired(false);
      await load();
    } catch (err) {
      const requestError = err as RequestError;
      setDeleteError(requestError.message);

      if (requestError.status === 409) {
        setConfirmRequired(true);
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="page">
      <h1>Checkpoints</h1>

      <div className="toolbar">
        <button onClick={() => openForm()}>Add checkpoint</button>
      </div>

      {error && <p className="error">{error}</p>}

      {loading ? (
        <p>Loading checkpoints...</p>
      ) : (
        <div className="card">
          <h2>Project checkpoints</h2>

          {!checkpoints.length ? (
            <p className="empty">No checkpoints yet</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Checkpoint</th>
                    <th>Rubric items</th>
                    <th>Maximum total</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {checkpoints.map((checkpoint) => (
                    <tr key={checkpoint.id}>
                      <td>
                        <strong>{checkpoint.name}</strong>
                        {checkpoint.items.length > 0 && (
                          <ul>
                            {checkpoint.items.map((item) => (
                              <li key={item.id}>
                                {item.name} ({item.max_marks} marks)
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td>{checkpoint.items.length}</td>
                      <td>{checkpoint.max_total}</td>
                      <td className="actions">
                        <button
                          className="btn-ghost"
                          onClick={() => openForm(checkpoint)}
                        >
                          Rename
                        </button>
                        <button
                          className="btn-ghost"
                          onClick={() => openDelete(checkpoint)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <dialog
        ref={formRef}
        className="modal"
        onClick={(e) =>
          e.target === e.currentTarget && formRef.current?.close()
        }
      >
        <form onSubmit={saveCheckpoint}>
          <h2>{editingId !== null ? "Rename checkpoint" : "Add checkpoint"}</h2>

          <input
            placeholder="Checkpoint name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />

          {formError && <p className="error">{formError}</p>}

          <div className="modal-actions">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => formRef.current?.close()}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving}>
              {saving ? "Saving..." : editingId !== null ? "Save" : "Create"}
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={deleteRef}
        className="modal"
        onClick={(e) =>
          e.target === e.currentTarget && deleteRef.current?.close()
        }
      >
        <h2>Delete checkpoint</h2>
        <p>
          Delete "{toDelete?.name}"? Its rubric items, marks, and comments will
          also be deleted. This cannot be undone.
        </p>

        {deleteError && <p className="error">{deleteError}</p>}

        <div className="modal-actions">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              deleteRef.current?.close();
              setToDelete(null);
              setConfirmRequired(false);
              setDeleteError("");
            }}
            disabled={deleting}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() => confirmDelete(confirmRequired)}
            disabled={deleting}
          >
            {deleting
              ? "Deleting..."
              : confirmRequired
                ? "Delete anyway"
                : "Delete"}
          </button>
        </div>
      </dialog>
    </div>
  );
}

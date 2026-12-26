import React, { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import {
  checkpointMaxTotal,
  type CheckpointListItem,
  type RubricItemRow,
} from "portal-shared";
import { api } from "../api";

interface RequestError extends Error {
  status?: number;
}

interface ItemDraft {
  name: string;
  maxMarks: string;
}

const EMPTY_DRAFT: ItemDraft = { name: "", maxMarks: "" };

function parseMaxMarks(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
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

  const [expandedIds, setExpandedIds] = useState<number[]>([]);
  const [newItemDrafts, setNewItemDrafts] = useState<Record<number, ItemDraft>>({});
  const [newItemErrors, setNewItemErrors] = useState<Record<number, string>>({});
  const [addingCheckpointId, setAddingCheckpointId] = useState<number | null>(null);

  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editItemDraft, setEditItemDraft] = useState<ItemDraft>(EMPTY_DRAFT);
  const [editItemError, setEditItemError] = useState("");
  const [savingItemId, setSavingItemId] = useState<number | null>(null);

  const [toDeleteItem, setToDeleteItem] = useState<RubricItemRow | null>(null);
  const [deleteItemError, setDeleteItemError] = useState("");
  const [deleteItemConfirmRequired, setDeleteItemConfirmRequired] = useState(false);
  const [deletingItem, setDeletingItem] = useState(false);

  const formRef = useRef<HTMLDialogElement>(null);
  const deleteRef = useRef<HTMLDialogElement>(null);
  const deleteItemRef = useRef<HTMLDialogElement>(null);

  const rubricBusy =
    addingCheckpointId !== null || savingItemId !== null || deletingItem;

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

  function updateCheckpointItems(
    checkpointId: number,
    updater: (items: RubricItemRow[]) => RubricItemRow[],
  ) {
    setCheckpoints((prev) =>
      prev.map((checkpoint) => {
        if (checkpoint.id !== checkpointId) return checkpoint;
        const items = updater(checkpoint.items);
        return {
          ...checkpoint,
          items,
          max_total: checkpointMaxTotal(items),
        };
      }),
    );
  }

  function toggleExpanded(checkpointId: number) {
    setExpandedIds((prev) =>
      prev.includes(checkpointId)
        ? prev.filter((id) => id !== checkpointId)
        : [...prev, checkpointId],
    );
  }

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

  function closeDelete() {
    deleteRef.current?.close();
    setToDelete(null);
    setConfirmRequired(false);
    setDeleteError("");
  }

  async function confirmDelete(confirm = false) {
    if (!toDelete) return;

    setDeleting(true);
    setDeleteError("");

    try {
      await api.deleteCheckpoint(toDelete.id, confirm);
      closeDelete();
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

  function getNewItemDraft(checkpointId: number): ItemDraft {
    return newItemDrafts[checkpointId] ?? EMPTY_DRAFT;
  }

  function setNewItemField(
    checkpointId: number,
    field: keyof ItemDraft,
    value: string,
  ) {
    setNewItemDrafts((prev) => ({
      ...prev,
      [checkpointId]: {
        ...(prev[checkpointId] ?? EMPTY_DRAFT),
        [field]: value,
      },
    }));
  }

  async function addRubricItem(e: FormEvent, checkpointId: number) {
    e.preventDefault();
    const draft = getNewItemDraft(checkpointId);
    const maxMarks = parseMaxMarks(draft.maxMarks);

    if (maxMarks === null) {
      setNewItemErrors((prev) => ({
        ...prev,
        [checkpointId]: "max_marks must be a number",
      }));
      return;
    }

    setNewItemErrors((prev) => ({ ...prev, [checkpointId]: "" }));
    setAddingCheckpointId(checkpointId);

    try {
      const created = await api.createRubricItem(checkpointId, {
        name: draft.name,
        max_marks: maxMarks,
      });
      updateCheckpointItems(checkpointId, (items) => [...items, created]);
      setNewItemDrafts((prev) => ({ ...prev, [checkpointId]: EMPTY_DRAFT }));
    } catch (err) {
      setNewItemErrors((prev) => ({
        ...prev,
        [checkpointId]: (err as Error).message,
      }));
    } finally {
      setAddingCheckpointId(null);
    }
  }

  function startEditItem(item: RubricItemRow) {
    setEditingItemId(item.id);
    setEditItemDraft({
      name: item.name,
      maxMarks: String(item.max_marks),
    });
    setEditItemError("");
  }

  function cancelEditItem() {
    setEditingItemId(null);
    setEditItemDraft(EMPTY_DRAFT);
    setEditItemError("");
  }

  async function saveRubricItem(e: FormEvent, item: RubricItemRow) {
    e.preventDefault();
    const maxMarks = parseMaxMarks(editItemDraft.maxMarks);

    if (maxMarks === null) {
      setEditItemError("max_marks must be a number");
      return;
    }

    setEditItemError("");
    setSavingItemId(item.id);

    try {
      const updated = await api.updateRubricItem(item.id, {
        name: editItemDraft.name,
        max_marks: maxMarks,
      });
      updateCheckpointItems(item.checkpoint_id, (items) =>
        items.map((existing) => (existing.id === updated.id ? updated : existing)),
      );
      cancelEditItem();
    } catch (err) {
      setEditItemError((err as Error).message);
    } finally {
      setSavingItemId(null);
    }
  }

  function openDeleteItem(item: RubricItemRow) {
    setToDeleteItem(item);
    setDeleteItemError("");
    setDeleteItemConfirmRequired(false);
    deleteItemRef.current?.showModal();
  }

  function closeDeleteItem() {
    deleteItemRef.current?.close();
    setToDeleteItem(null);
    setDeleteItemConfirmRequired(false);
    setDeleteItemError("");
  }

  async function confirmDeleteItem(confirm = false) {
    if (!toDeleteItem) return;

    setDeletingItem(true);
    setDeleteItemError("");

    try {
      await api.deleteRubricItem(toDeleteItem.id, confirm);
      const { checkpoint_id, id } = toDeleteItem;
      updateCheckpointItems(checkpoint_id, (items) =>
        items.filter((item) => item.id !== id),
      );
      if (editingItemId === id) {
        cancelEditItem();
      }
      closeDeleteItem();
    } catch (err) {
      const requestError = err as RequestError;
      setDeleteItemError(requestError.message);

      if (requestError.status === 409) {
        setDeleteItemConfirmRequired(true);
      }
    } finally {
      setDeletingItem(false);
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
                  {checkpoints.map((checkpoint) => {
                    const isExpanded = expandedIds.includes(checkpoint.id);
                    const total = checkpointMaxTotal(checkpoint.items);
                    const newDraft = getNewItemDraft(checkpoint.id);
                    const newError = newItemErrors[checkpoint.id] ?? "";

                    return (
                      <Fragment key={checkpoint.id}>
                        <tr>
                          <td>
                            <strong>{checkpoint.name}</strong>
                            {!isExpanded && checkpoint.items.length > 0 && (
                              <ul className="rubric-item-summary">
                                {checkpoint.items.map((item) => (
                                  <li key={item.id}>
                                    {item.name} ({item.max_marks} marks)
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td>{checkpoint.items.length}</td>
                          <td>{total}</td>
                          <td className="actions">
                            <button
                              type="button"
                              className="btn-ghost"
                              aria-expanded={isExpanded}
                              onClick={() => toggleExpanded(checkpoint.id)}
                            >
                              {isExpanded ? "Hide rubric" : "Edit rubric"}
                            </button>
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => openForm(checkpoint)}
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => openDelete(checkpoint)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="rubric-row">
                            <td colSpan={4}>
                              <section
                                className="rubric-editor"
                                aria-label={`Rubric for ${checkpoint.name}`}
                              >
                                <div className="rubric-header">
                                  <h3>Rubric for {checkpoint.name}</h3>
                                  <span className="rubric-total">
                                    Total: {total} marks
                                  </span>
                                </div>

                                {!checkpoint.items.length ? (
                                  <p className="empty">No rubric items yet</p>
                                ) : (
                                  <ul className="rubric-list">
                                    {checkpoint.items.map((item) => (
                                      <li key={item.id} className="rubric-item">
                                        {editingItemId === item.id ? (
                                          <form
                                            className="rubric-form"
                                            noValidate
                                            onSubmit={(e) =>
                                              void saveRubricItem(e, item)
                                            }
                                          >
                                            <input
                                              className="rubric-name-input"
                                              aria-label="Item name"
                                              placeholder="Item name"
                                              value={editItemDraft.name}
                                              onChange={(e) =>
                                                setEditItemDraft((prev) => ({
                                                  ...prev,
                                                  name: e.target.value,
                                                }))
                                              }
                                              disabled={rubricBusy}
                                            />
                                            <input
                                              className="rubric-max-input"
                                              type="number"
                                              step="0.5"
                                              min="0.5"
                                              max="100"
                                              aria-label="Max marks"
                                              placeholder="Max marks"
                                              value={editItemDraft.maxMarks}
                                              onChange={(e) =>
                                                setEditItemDraft((prev) => ({
                                                  ...prev,
                                                  maxMarks: e.target.value,
                                                }))
                                              }
                                              disabled={rubricBusy}
                                            />
                                            <div className="rubric-form-actions">
                                              <button
                                                type="submit"
                                                disabled={rubricBusy}
                                              >
                                                {savingItemId === item.id
                                                  ? "Saving..."
                                                  : "Save"}
                                              </button>
                                              <button
                                                type="button"
                                                className="btn-ghost"
                                                onClick={cancelEditItem}
                                                disabled={rubricBusy}
                                              >
                                                Cancel
                                              </button>
                                            </div>
                                            {editItemError && (
                                              <p className="error" role="alert">
                                                {editItemError}
                                              </p>
                                            )}
                                          </form>
                                        ) : (
                                          <>
                                            <div className="rubric-item-info">
                                              <strong>{item.name}</strong>
                                              <span className="rubric-item-meta">
                                                {item.max_marks} marks
                                              </span>
                                            </div>
                                            <div className="rubric-item-actions">
                                              <button
                                                type="button"
                                                className="btn-ghost"
                                                onClick={() => startEditItem(item)}
                                                disabled={rubricBusy}
                                              >
                                                Edit
                                              </button>
                                              <button
                                                type="button"
                                                className="btn-ghost"
                                                onClick={() => openDeleteItem(item)}
                                                disabled={rubricBusy}
                                              >
                                                Delete
                                              </button>
                                            </div>
                                          </>
                                        )}
                                      </li>
                                    ))}
                                  </ul>
                                )}

                                <form
                                  className="rubric-form"
                                  noValidate
                                  onSubmit={(e) =>
                                    void addRubricItem(e, checkpoint.id)
                                  }
                                >
                                  <input
                                    className="rubric-name-input"
                                    aria-label="New item name"
                                    placeholder="New item name"
                                    value={newDraft.name}
                                    onChange={(e) =>
                                      setNewItemField(
                                        checkpoint.id,
                                        "name",
                                        e.target.value,
                                      )
                                    }
                                    disabled={rubricBusy}
                                  />
                                  <input
                                    className="rubric-max-input"
                                    type="number"
                                    step="0.5"
                                    min="0.5"
                                    max="100"
                                    aria-label="New item max marks"
                                    placeholder="Max marks"
                                    value={newDraft.maxMarks}
                                    onChange={(e) =>
                                      setNewItemField(
                                        checkpoint.id,
                                        "maxMarks",
                                        e.target.value,
                                      )
                                    }
                                    disabled={rubricBusy}
                                  />
                                  <button type="submit" disabled={rubricBusy}>
                                    {addingCheckpointId === checkpoint.id
                                      ? "Adding..."
                                      : "Add item"}
                                  </button>
                                  {newError && (
                                    <p className="error" role="alert">
                                      {newError}
                                    </p>
                                  )}
                                </form>
                              </section>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <dialog
        ref={formRef}
        className="modal"
        aria-labelledby="checkpoint-form-title"
        onClick={(e) =>
          e.target === e.currentTarget && formRef.current?.close()
        }
      >
        <form onSubmit={saveCheckpoint}>
          <h2 id="checkpoint-form-title">
            {editingId !== null ? "Rename checkpoint" : "Add checkpoint"}
          </h2>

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
        aria-labelledby="delete-checkpoint-title"
        onCancel={(e) => {
          e.preventDefault();
          closeDelete();
        }}
        onClick={(e) => e.target === e.currentTarget && closeDelete()}
      >
        <h2 id="delete-checkpoint-title">Delete checkpoint</h2>
        <p>
          Delete "{toDelete?.name}"? Its rubric items, marks, and comments will
          also be deleted. This cannot be undone.
        </p>

        {deleteError && <p className="error">{deleteError}</p>}

        <div className="modal-actions">
          <button
            type="button"
            className="btn-ghost"
            onClick={closeDelete}
            disabled={deleting}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() => void confirmDelete(confirmRequired)}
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

      <dialog
        ref={deleteItemRef}
        className="modal"
        aria-labelledby="delete-rubric-item-title"
        onCancel={(e) => {
          e.preventDefault();
          closeDeleteItem();
        }}
        onClick={(e) => e.target === e.currentTarget && closeDeleteItem()}
      >
        <h2 id="delete-rubric-item-title">Delete rubric item</h2>
        <p>
          Delete "{toDeleteItem?.name}" ({toDeleteItem?.max_marks} marks)? This
          cannot be undone.
        </p>

        {deleteItemError && (
          <p className="error" role="alert">
            {deleteItemError}
          </p>
        )}

        <div className="modal-actions">
          <button
            type="button"
            className="btn-ghost"
            onClick={closeDeleteItem}
            disabled={deletingItem}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() => void confirmDeleteItem(deleteItemConfirmRequired)}
            disabled={deletingItem}
          >
            {deletingItem
              ? "Deleting..."
              : deleteItemConfirmRequired
                ? "Delete anyway"
                : "Delete"}
          </button>
        </div>
      </dialog>
    </div>
  );
}

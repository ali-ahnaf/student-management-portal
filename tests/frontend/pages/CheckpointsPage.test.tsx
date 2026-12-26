import { screen, waitFor, within } from '@testing-library/react';
import type { CheckpointListItem, RubricItemRow } from 'portal-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CheckpointsPage from '../../../frontend/src/pages/CheckpointsPage';
import { mockedApi, renderWithRouter, stubDialog } from '../helpers';

vi.mock('../../../frontend/src/api');

function makeItem(overrides: Partial<RubricItemRow> = {}): RubricItemRow {
  return {
    id: 11,
    checkpoint_id: 1,
    name: 'Feature Completion',
    max_marks: 2,
    position: 0,
    ...overrides,
  };
}

function makeCheckpoint(overrides: Partial<CheckpointListItem> = {}): CheckpointListItem {
  const items = overrides.items ?? [
    makeItem({ id: 11, name: 'Feature Completion', max_marks: 2, position: 0 }),
    makeItem({ id: 12, name: 'Integration', max_marks: 1.5, position: 1 }),
  ];
  return {
    id: 1,
    semester_id: 1,
    name: 'Checkpoint 1',
    position: 0,
    items,
    max_total: items.reduce((sum, item) => sum + item.max_marks, 0),
    ...overrides,
  };
}

function apiError(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

let spies: ReturnType<typeof stubDialog>;

async function renderAndExpand(checkpoint = makeCheckpoint()) {
  mockedApi.getCheckpoints.mockResolvedValue([checkpoint]);
  const view = renderWithRouter(<CheckpointsPage />);
  await screen.findByText(checkpoint.name);
  await view.user.click(screen.getByRole('button', { name: 'Edit rubric' }));
  const editor = screen.getByRole('region', { name: `Rubric for ${checkpoint.name}` });
  return { ...view, editor };
}

describe('CheckpointsPage rubric editor', () => {
  beforeEach(() => {
    spies = stubDialog();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('adds a rubric item and updates the total without reloading', async () => {
    const created = makeItem({ id: 13, name: 'Presentation', max_marks: 2.5, position: 2 });
    mockedApi.createRubricItem.mockResolvedValue(created);
    const { user, editor } = await renderAndExpand();

    expect(within(editor).getByText('Total: 3.5 marks')).toBeInTheDocument();

    await user.type(within(editor).getByLabelText('New item name'), 'Presentation');
    await user.type(within(editor).getByLabelText('New item max marks'), '2.5');
    await user.click(within(editor).getByRole('button', { name: 'Add item' }));

    await waitFor(() =>
      expect(mockedApi.createRubricItem).toHaveBeenCalledWith(1, {
        name: 'Presentation',
        max_marks: 2.5,
      }),
    );
    expect(within(editor).getByText('Presentation')).toBeInTheDocument();
    expect(within(editor).getByText('Total: 6 marks')).toBeInTheDocument();
    expect(mockedApi.getCheckpoints).toHaveBeenCalledOnce();
  });

  it('edits an item and updates the total immediately', async () => {
    const updated = makeItem({ id: 11, name: 'Core Features', max_marks: 4, position: 0 });
    mockedApi.updateRubricItem.mockResolvedValue(updated);
    const { user, editor } = await renderAndExpand();

    const firstItem = within(editor).getByText('Feature Completion').closest('li')!;
    await user.click(within(firstItem).getByRole('button', { name: 'Edit' }));

    const nameInput = within(editor).getByLabelText('Item name');
    const maxInput = within(editor).getByLabelText('Max marks');
    await user.clear(nameInput);
    await user.type(nameInput, 'Core Features');
    await user.clear(maxInput);
    await user.type(maxInput, '4');
    await user.click(within(editor).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockedApi.updateRubricItem).toHaveBeenCalledWith(11, {
        name: 'Core Features',
        max_marks: 4,
      }),
    );
    expect(within(editor).getByText('Core Features')).toBeInTheDocument();
    expect(within(editor).getByText('Total: 5.5 marks')).toBeInTheDocument();
  });

  it('shows the server student list inline when lowering max_marks is rejected with 409', async () => {
    const message = 'Marks above the new maximum: 9999-0-00-001 (3), 9999-0-00-002 (2.5)';
    mockedApi.updateRubricItem.mockRejectedValue(apiError(message, 409));
    const { user, editor } = await renderAndExpand();

    const firstItem = within(editor).getByText('Feature Completion').closest('li')!;
    await user.click(within(firstItem).getByRole('button', { name: 'Edit' }));

    const maxInput = within(editor).getByLabelText('Max marks');
    await user.clear(maxInput);
    await user.type(maxInput, '1');
    await user.click(within(editor).getByRole('button', { name: 'Save' }));

    expect(await within(editor).findByRole('alert')).toHaveTextContent(message);
    expect(within(editor).getByText('Total: 3.5 marks')).toBeInTheDocument();
  });

  it('warns on 409 when deleting an item with marks and supports cancel and delete anyway', async () => {
    const message = 'This rubric item has 2 marks that would be deleted. Send confirm=true to delete anyway.';
    mockedApi.deleteRubricItem
      .mockRejectedValueOnce(apiError(message, 409))
      .mockResolvedValueOnce({ deleted: true });

    const { user, editor } = await renderAndExpand();
    const firstItem = within(editor).getByText('Feature Completion').closest('li')!;

    await user.click(within(firstItem).getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete rubric item' });
    expect(spies.showModal).toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    expect(within(dialog).getByRole('button', { name: 'Delete anyway' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(within(editor).getByText('Feature Completion')).toBeInTheDocument();
    expect(mockedApi.deleteRubricItem).toHaveBeenCalledTimes(1);

    mockedApi.deleteRubricItem.mockReset();
    mockedApi.deleteRubricItem
      .mockRejectedValueOnce(apiError(message, 409))
      .mockResolvedValueOnce({ deleted: true });

    await user.click(within(firstItem).getByRole('button', { name: 'Delete' }));
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await user.click(await within(dialog).findByRole('button', { name: 'Delete anyway' }));

    await waitFor(() => expect(mockedApi.deleteRubricItem).toHaveBeenLastCalledWith(11, true));
    expect(within(editor).queryByText('Feature Completion')).not.toBeInTheDocument();
    expect(within(editor).getByText('Total: 1.5 marks')).toBeInTheDocument();
  });

  it('disables rubric buttons while a request is in flight', async () => {
    let resolveAdd!: (item: RubricItemRow) => void;
    mockedApi.createRubricItem.mockReturnValue(
      new Promise<RubricItemRow>((resolve) => {
        resolveAdd = resolve;
      }),
    );

    const { user, editor } = await renderAndExpand();
    await user.type(within(editor).getByLabelText('New item name'), 'Demo');
    await user.type(within(editor).getByLabelText('New item max marks'), '1');
    await user.click(within(editor).getByRole('button', { name: 'Add item' }));

    expect(within(editor).getByRole('button', { name: 'Adding...' })).toBeDisabled();
    const firstItem = within(editor).getByText('Feature Completion').closest('li')!;
    expect(within(firstItem).getByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(within(firstItem).getByRole('button', { name: 'Delete' })).toBeDisabled();

    resolveAdd(makeItem({ id: 13, name: 'Demo', max_marks: 1, position: 2 }));
    await waitFor(() => expect(within(editor).getByRole('button', { name: 'Add item' })).toBeEnabled());
  });
});

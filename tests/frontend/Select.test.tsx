import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Select from '../../frontend/src/components/Select';

const OPTIONS = ['Apple', 'Banana', 'Blueberry', 'Cherry', 'Dragon fruit', 'Dragon root'].map((label) => ({ value: label, label }));

function Fruit({ disabled = false }: { disabled?: boolean }) {
  const [value, setValue] = useState('Banana');
  return <Select label="Fruit" value={value} onChange={setValue} options={OPTIONS} disabled={disabled} />;
}

async function setup() {
  const user = userEvent.setup();
  render(<Fruit />);
  await user.tab();
  return { user, trigger: screen.getByRole('combobox', { name: 'Fruit' }) };
}

// The option that aria-activedescendant points at.
function activeOption() {
  const id = screen.getByRole('combobox').getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.textContent : null;
}

describe('Select keyboard support', () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ['{Home}', 'Apple'],
    ['{End}', 'Dragon root'],
    ['{ArrowDown}', 'Banana'],
    ['{ArrowUp}', 'Banana'],
  ])('%s opens a closed list on %s', async (key, expected) => {
    const { user, trigger } = await setup();
    await user.keyboard(key);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(activeOption()).toBe(expected);
  });

  it('moves with Home, End and the arrows, wrapping at both ends', async () => {
    const { user } = await setup();
    await user.keyboard('{ArrowDown}{End}');
    expect(activeOption()).toBe('Dragon root');
    await user.keyboard('{ArrowDown}');
    expect(activeOption()).toBe('Apple');
    await user.keyboard('{ArrowUp}');
    expect(activeOption()).toBe('Dragon root');
    await user.keyboard('{Home}');
    expect(activeOption()).toBe('Apple');
  });

  it.each(['{Enter}', ' '])('picks the active option with "%s"', async (key) => {
    const { user, trigger } = await setup();
    await user.keyboard('{End}');
    await user.keyboard(key);
    expect(trigger).toHaveTextContent('Dragon root');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it.each(['{Enter}', ' '])('opens a closed list with "%s"', async (key) => {
    const { user, trigger } = await setup();
    await user.keyboard(key);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(activeOption()).toBe('Banana');
  });

  it.each(['{Escape}', '{Tab}'])('%s closes without changing the value', async (key) => {
    const { user, trigger } = await setup();
    await user.keyboard('{End}');
    await user.keyboard(key);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).not.toHaveAttribute('aria-activedescendant');
    expect(trigger).toHaveTextContent('Banana');
  });

  it('links the trigger to the listbox and the active option', async () => {
    const { user, trigger } = await setup();
    expect(trigger).not.toHaveAttribute('aria-controls');
    await user.keyboard('{ArrowDown}');
    expect(trigger).toHaveAttribute('aria-controls', screen.getByRole('listbox', { name: 'Fruit' }).id);
    expect(trigger).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Banana' }).id);
    expect(trigger).toHaveFocus();
  });

  it('cycles through matches when one letter is repeated, ignoring case', async () => {
    const { user } = await setup();
    await user.keyboard('b');
    expect(activeOption()).toBe('Blueberry');
    await user.keyboard('B');
    expect(activeOption()).toBe('Banana');
  });

  it('matches several letters, including spaces', async () => {
    const { user, trigger } = await setup();
    await user.keyboard('dragon r');
    expect(activeOption()).toBe('Dragon root');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('starts a new search after a pause', async () => {
    vi.useFakeTimers();
    render(<Fruit />);
    const trigger = screen.getByRole('combobox');
    fireEvent.keyDown(trigger, { key: 'c' });
    expect(activeOption()).toBe('Cherry');
    vi.advanceTimersByTime(600);
    fireEvent.keyDown(trigger, { key: 'a' });
    expect(activeOption()).toBe('Apple');
  });

  it('keeps the active option when nothing matches', async () => {
    const { user } = await setup();
    await user.keyboard('z');
    expect(activeOption()).toBe('Banana');
  });

  it('leaves browser shortcuts alone', async () => {
    const { user, trigger } = await setup();
    await user.keyboard('{Control>}a{/Control}');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('ignores keys when disabled', () => {
    render(<Fruit disabled />);
    const trigger = screen.getByRole('combobox');
    for (const key of ['Home', 'End', 'a', 'ArrowDown']) fireEvent.keyDown(trigger, { key });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('cancels Escape only while open, so an enclosing dialog closes on the second press', async () => {
    const { user, trigger } = await setup();
    await user.keyboard('{ArrowDown}');
    expect(fireEvent.keyDown(trigger, { key: 'Escape' })).toBe(false); // default prevented
    expect(fireEvent.keyDown(trigger, { key: 'Escape' })).toBe(true);
  });
});

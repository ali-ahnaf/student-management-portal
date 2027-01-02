import React, { useState } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TimePicker from '../../../frontend/src/components/TimePicker';

function ControlledTimePicker({ initial = '01:00' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <TimePicker value={value} onChange={setValue} label="Expiry time" />;
}

describe('TimePicker keyboard navigation', () => {
  it('wraps ArrowUp and ArrowDown within a column', () => {
    render(<ControlledTimePicker initial="01:00" />);

    const trigger = screen.getByRole('button', { name: 'Expiry time' });
    fireEvent.click(trigger);

    const hour01 = screen.getByRole('button', { name: '01' });
    const hour12 = screen.getByRole('button', { name: '12' });

    hour01.focus();
    fireEvent.keyDown(hour01, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(hour12);

    fireEvent.keyDown(hour12, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(hour01);
  });

  it('wraps ArrowLeft and ArrowRight between columns', () => {
    render(<ControlledTimePicker initial="01:00" />);

    const trigger = screen.getByRole('button', { name: 'Expiry time' });
    fireEvent.click(trigger);

    const hour01 = screen.getByRole('button', { name: '01' });
    const am = screen.getByRole('button', { name: 'AM' });

    hour01.focus();
    fireEvent.keyDown(hour01, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(am);

    fireEvent.keyDown(am, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(hour01);
  });

  it('closes the menu on Escape and returns focus to the trigger', () => {
    render(<ControlledTimePicker initial="01:00" />);

    const trigger = screen.getByRole('button', { name: 'Expiry time' });
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Expiry time' })).toBeTruthy();

    const hour01 = screen.getByRole('button', { name: '01' });
    hour01.focus();
    fireEvent.keyDown(hour01, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Expiry time' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

function getTrigger() {
  return screen.getByRole('button', { name: 'Expiry time' });
}

async function openPicker(value: string) {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<TimePicker label="Expiry time" value={value} onChange={onChange} />);
  await user.click(getTrigger());
  return { user, onChange };
}

function button(name: string) {
  return screen.getByRole('button', { name });
}

function column(name: string) {
  return within(screen.getByLabelText(name));
}

describe('TimePicker display', () => {
  it('shows the default placeholder when empty', () => {
    render(<TimePicker label="Expiry time" value="" onChange={vi.fn()} />);
    expect(getTrigger().textContent).toBe('No expiry');
  });

  it('shows a custom placeholder', () => {
    render(<TimePicker label="Expiry time" value="" placeholder="Pick a time" onChange={vi.fn()} />);
    expect(getTrigger().textContent).toBe('Pick a time');
  });

  it.each([
    ['14:05', '02:05 PM'],
    ['00:00', '12:00 AM'],
    ['12:30', '12:30 PM'],
    ['09:00', '09:00 AM'],
    ['14:07', '02:07 PM'],
  ])('shows %s as %s', (value, text) => {
    render(<TimePicker label="Expiry time" value={value} onChange={vi.fn()} />);
    expect(getTrigger().textContent).toBe(text);
  });
});

describe('TimePicker selection', () => {
  it.each([
    ['14:05', '03', '15:05'],
    ['09:05', '12', '00:05'],
    ['14:05', '12', '12:05'],
    ['14:05', '30', '14:30'],
    ['09:15', 'PM', '21:15'],
    ['21:15', 'AM', '09:15'],
    ['00:10', 'PM', '12:10'],
    ['12:10', 'AM', '00:10'],
  ])('from %s, picking %s gives %s', async (value, name, result) => {
    const { user, onChange } = await openPicker(value);
    await user.click(button(name));
    expect(onChange).toHaveBeenCalledWith(result);
  });
});

describe('TimePicker dialog', () => {
  it('has 12 hours, 12 minutes and AM/PM', async () => {
    await openPicker('14:05');
    expect(screen.getByRole('dialog', { name: 'Expiry time' })).toBeTruthy();
    expect(column('Hour').getAllByRole('button')).toHaveLength(12);
    expect(column('Minute').getAllByRole('button')).toHaveLength(12);
    expect(column('AM or PM').getAllByRole('button')).toHaveLength(2);
  });

  it('marks the current time as pressed', async () => {
    await openPicker('14:05');
    expect(column('Hour').getByRole('button', { pressed: true }).textContent).toBe('02');
    expect(column('Minute').getByRole('button', { pressed: true }).textContent).toBe('05');
    expect(column('AM or PM').getByRole('button', { pressed: true }).textContent).toBe('PM');
  });

  it('has no pressed minute for a value off the 5-minute step', async () => {
    await openPicker('14:07');
    expect(column('Minute').queryByRole('button', { pressed: true })).toBeNull();
  });
});

describe('TimePicker defaults', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['Hour', '04', '16:00'],
    ['Minute', '25', '15:25'],
    ['AM or PM', 'AM', '03:00'],
    ['AM or PM', 'PM', '15:00'],
  ])('uses the current time: %s %s gives %s', async (col, name, result) => {
    // Only the clock is faked, so userEvent's own timers keep working.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 1, 15, 0));
    const { user, onChange } = await openPicker('');
    await user.click(column(col).getByRole('button', { name }));
    expect(onChange).toHaveBeenCalledWith(result);
  });
});

describe('TimePicker closing', () => {
  it('Clear sends an empty value and closes', async () => {
    const { user, onChange } = await openPicker('14:05');
    await user.click(button('Clear'));
    expect(onChange).toHaveBeenCalledWith('');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Done closes without changing the value', async () => {
    const { user, onChange } = await openPicker('14:05');
    await user.click(button('Done'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('prevents Escape only when open', async () => {
    await openPicker('14:05');
    // fireEvent returns false when preventDefault was called
    expect(fireEvent.keyDown(getTrigger(), { key: 'Escape' })).toBe(false);
    expect(fireEvent.keyDown(getTrigger(), { key: 'Escape' })).toBe(true);
  });

  it('closes on a click outside', async () => {
    const { user } = await openPicker('14:05');
    render(<button type="button">Outside</button>);
    await user.click(button('Outside'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes when Tab moves focus outside', async () => {
    const { user } = await openPicker('14:05');
    render(<button type="button">Outside</button>);
    act(() => button('Done').focus());
    await user.tab();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays open when focus moves inside', async () => {
    const { user } = await openPicker('14:05');
    await user.tab();
    await user.tab();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe('TimePicker multiple steps', () => {
  it('updates the trigger after each pick', async () => {
    const user = userEvent.setup();
    render(<ControlledTimePicker initial="09:00" />);
    await user.click(getTrigger());
    await user.click(button('03'));
    expect(getTrigger().textContent).toBe('03:00 AM');
    await user.click(button('30'));
    expect(getTrigger().textContent).toBe('03:30 AM');
    await user.click(button('PM'));
    expect(getTrigger().textContent).toBe('03:30 PM');
  });
});
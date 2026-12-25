import React, { useEffect, useId, useRef, useState } from 'react';

// Custom dropdown (replaces the native <select>). options: [{ value, label }].
// ponytail: popup always opens downward; add flip-on-overflow if one ever sits at the page bottom.
interface SelectProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label: string; // accessible name of the trigger button
  disabled?: boolean;
}

const TYPE_AHEAD_RESET_MS = 500;

export default function Select<T extends string>({ value, onChange, options, label, disabled = false }: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.findIndex((o) => o.value === value);
  const typed = useRef({ text: '', at: 0 });
  const id = useId();
  const menuId = `${id}-menu`;
  const optionId = (i: number) => `${id}-option-${i}`;

  // Keep the active option visible when the keyboard moves through a long list.
  // Optional call: jsdom has no scrollIntoView.
  useEffect(() => {
    if (open) document.getElementById(optionId(active))?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  function toggle() {
    if (disabled) return;

    typed.current = { text: '', at: 0 };
    setActive(Math.max(selected, 0));
    setOpen((o) => !o);
  }

  // Opens the list if needed and makes option i the active one.
  function moveTo(i: number) {
    if (!open) toggle();
    setActive(i);
  }

  function typeToSelect(char: string) {
    const now = Date.now();
    const previous = now - typed.current.at < TYPE_AHEAD_RESET_MS ? typed.current.text : '';
    const text = previous + char.toLowerCase();

    // Repeating one letter steps through the options that start with it.
    const repeated = [...text].every((c) => c === text[0]);
    const query = repeated ? text[0] : text;
    const current = open ? active : Math.max(selected, 0);
    // A single letter searches after the current option, a longer query includes it.
    const start = repeated ? current + 1 : current;
    const match = options
      .map((_, offset) => (start + offset) % options.length)
      .find((i) => options[i].label.toLowerCase().startsWith(query));

    moveTo(match ?? current);
    // Stored after moveTo, because opening the list clears the buffer.
    typed.current = { text, at: now };
  }

  function pick(i: number) {
    onChange(options[i].value);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (disabled) return;
    if (e.key === 'Escape' && open) e.preventDefault(); // keep an enclosing <dialog> open
    if (e.key === 'Escape' || e.key === 'Tab') return setOpen(false);

    const typing = Date.now() - typed.current.at < TYPE_AHEAD_RESET_MS && typed.current.text !== '';
    const printable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return toggle();
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      moveTo(e.key === 'Home' ? 0 : options.length - 1);
    } else if (printable && (e.key !== ' ' || typing)) {
      e.preventDefault();
      typeToSelect(e.key);
    } else if (open && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      pick(active);
    }
  }

  return (
    <div className="select" ref={ref}>
      <button
        type="button"
        className="select-trigger"
        role="combobox"
        aria-label={label}
        aria-controls={open ? menuId : undefined}
        aria-activedescendant={open ? optionId(active) : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={onKeyDown}
        disabled={disabled}
      >
        {options[selected]?.label}
        <span className="select-caret" />
      </button>
      {open && (
        <ul className="select-menu" role="listbox" id={menuId} aria-label={label}>
          {options.map((o, i) => (
            <li
              key={o.value}
              id={optionId(i)}
              role="option"
              aria-selected={i === selected}
              className={i === active ? 'active' : ''}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(i)}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

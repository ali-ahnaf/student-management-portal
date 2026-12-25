import React, { useState } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import Select from "../../../frontend/src/components/Select";
const options = [
  { value: "apple", label: "Apple" },
  { value: "banana", label: "Banana" },
  { value: "orange", label: "Orange" },
];

function setup() {
  const onChange = vi.fn();
  const user = userEvent.setup();

  const view = render(
    <Select
      value="banana"
      onChange={onChange}
      options={options}
      label="Choose fruit"
    />,
  );

  const trigger = screen.getByRole("combobox", {
    name: "Choose fruit",
  });

  return { user, onChange, trigger, ...view };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Select component", () => {
  // 1. Initial closed state
  it("shows the selected label when closed", () => {
    const { trigger } = setup();

    expect(trigger).toHaveTextContent("Banana");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  // 2. Opening the dropdown
  it("opens and displays all options with the correct selection", async () => {
    const { user, trigger } = setup();

    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(3);

    expect(screen.getByRole("option", { name: "Apple" })).toHaveAttribute(
      "aria-selected",
      "false",
    );

    expect(screen.getByRole("option", { name: "Banana" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    expect(screen.getByRole("option", { name: "Orange" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });

  // 3. Selecting an option
  it("calls onChange once and closes after selecting an option", async () => {
    const { user, trigger, onChange } = setup();

    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "Orange" }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("orange");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  // 4. Closing by clicking the trigger again
  it("closes when the trigger is clicked again", async () => {
    const { user, trigger, onChange } = setup();

    await user.click(trigger);
    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  // 5(a). Opening with ArrowDown
  it("opens with ArrowDown and highlights the selected option", async () => {
    const { user, trigger } = setup();

    trigger.focus();
    await user.keyboard("{ArrowDown}");

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    expect(screen.getByRole("option", { name: "Banana" })).toHaveClass(
      "active",
    );
  });

  // 5(b). ArrowDown navigation and wrap-around
  it("moves the highlight down and wraps from last to first", async () => {
    const { user, trigger } = setup();

    trigger.focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{ArrowDown}");

    expect(screen.getByRole("option", { name: "Orange" })).toHaveClass(
      "active",
    );

    expect(screen.getByRole("option", { name: "Banana" })).not.toHaveClass(
      "active",
    );

    await user.keyboard("{ArrowDown}");

    expect(screen.getByRole("option", { name: "Apple" })).toHaveClass("active");

    expect(screen.getByRole("option", { name: "Orange" })).not.toHaveClass(
      "active",
    );
  });

  // 5(c). ArrowUp navigation and wrap-around
  it("moves the highlight up and wraps from first to last", async () => {
    const { user, trigger } = setup();

    trigger.focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{ArrowUp}");

    expect(screen.getByRole("option", { name: "Apple" })).toHaveClass("active");

    expect(screen.getByRole("option", { name: "Banana" })).not.toHaveClass(
      "active",
    );

    await user.keyboard("{ArrowUp}");

    expect(screen.getByRole("option", { name: "Orange" })).toHaveClass(
      "active",
    );

    expect(screen.getByRole("option", { name: "Apple" })).not.toHaveClass(
      "active",
    );
  });

  // 5(d). Selecting with Enter
  it("selects the highlighted option when Enter is pressed", async () => {
    const { user, trigger, onChange } = setup();

    trigger.focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("orange");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  // 5(e). Closing with Escape
  it("closes with Escape without changing the value", async () => {
    const { user, trigger, onChange } = setup();

    await user.click(trigger);
    await user.keyboard("{Escape}");

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  // 5(f). Closing with Tab
  it("closes when Tab is pressed", async () => {
    const { user, trigger, onChange } = setup();

    await user.click(trigger);
    await user.tab();

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  // 6(a). Escape prevents default when open
  it("prevents the default Escape action when open", async () => {
    const { user, trigger } = setup();

    await user.click(trigger);

    const result = fireEvent.keyDown(trigger, {
      key: "Escape",
      cancelable: true,
    });

    expect(result).toBe(false);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  // 6(b). Escape does not prevent default when closed
  it("does not prevent the default Escape action when closed", () => {
    const { trigger } = setup();

    const result = fireEvent.keyDown(trigger, {
      key: "Escape",
      cancelable: true,
    });

    expect(result).toBe(true);
  });

  // 7(a). Outside mousedown
  it("closes when a mousedown occurs outside the component", async () => {
    const { user, trigger, onChange } = setup();

    await user.click(trigger);
    fireEvent.mouseDown(document.body);

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  // 7(b). Inside mousedown
  it("stays open when a mousedown occurs inside the component", async () => {
    const { user, trigger } = setup();

    await user.click(trigger);

    fireEvent.mouseDown(screen.getByRole("option", { name: "Apple" }));

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  // 8. Mouse hover
  it("moves the highlight when hovering over an option", async () => {
    const { user, trigger, onChange } = setup();

    await user.click(trigger);

    const apple = screen.getByRole("option", { name: "Apple" });
    const banana = screen.getByRole("option", { name: "Banana" });

    await user.hover(apple);

    expect(apple).toHaveClass("active");
    expect(banana).not.toHaveClass("active");
    expect(onChange).not.toHaveBeenCalled();
  });

  // 9. Controlled component behaviour
  it("updates the trigger label when the parent value changes", async () => {
    const user = userEvent.setup();

    function ControlledSelect() {
      const [value, setValue] = useState("banana");

      return (
        <Select
          value={value}
          onChange={setValue}
          options={options}
          label="Choose fruit"
        />
      );
    }

    render(<ControlledSelect />);

    const trigger = screen.getByRole("combobox", {
      name: "Choose fruit",
    });

    expect(trigger).toHaveTextContent("Banana");

    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "Apple" }));

    expect(trigger).toHaveTextContent("Apple");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  // 10(a). Listener cleanup on close
  it("removes the mousedown listener when the dropdown closes", async () => {
    const { user, trigger } = setup();

    const addSpy = vi.spyOn(document, "addEventListener");
    const removeSpy = vi.spyOn(document, "removeEventListener");

    await user.click(trigger);

    const listener = addSpy.mock.calls.find(
      ([event]) => event === "mousedown",
    )?.[1];

    expect(listener).toBeDefined();

    await user.click(trigger);

    expect(removeSpy).toHaveBeenCalledWith("mousedown", listener);
  });

  // 10(b). Listener cleanup on unmount
  it("removes the mousedown listener when the component unmounts", async () => {
    const { user, trigger, unmount } = setup();

    const addSpy = vi.spyOn(document, "addEventListener");
    const removeSpy = vi.spyOn(document, "removeEventListener");

    await user.click(trigger);

    const listener = addSpy.mock.calls.find(
      ([event]) => event === "mousedown",
    )?.[1];

    expect(listener).toBeDefined();

    unmount();

    expect(removeSpy).toHaveBeenCalledWith("mousedown", listener);
  });
});

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import CopyLinkButton from "../../../frontend/src/components/CopyLinkButton";

function mockClipboard(writeText: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CopyLinkButton", () => {
  it("copies the full exam URL and shows Copied", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    mockClipboard(writeText);

    render(<CopyLinkButton shareToken="tok-abc123" />);
    await user.click(screen.getByRole("button", { name: "Copy exam link" }));

    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/exam/tok-abc123`,
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Copied");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an error when copying fails", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValue(new Error("Permission denied"));
    mockClipboard(writeText);

    render(<CopyLinkButton shareToken="tok-abc123" />);
    await user.click(screen.getByRole("button", { name: "Copy exam link" }));

    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/exam/tok-abc123`,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to copy link",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows an error when the clipboard is not available", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });

    render(<CopyLinkButton shareToken="tok-abc123" />);
    await user.click(screen.getByRole("button", { name: "Copy exam link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to copy link",
    );
  });
});


import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../frontend/src/App";
import { api } from "../../frontend/src/api";

vi.mock("../../frontend/src/api", () => ({
  api: {
    me: vi.fn(),
  },
}));

vi.mock("../../frontend/src/components/Nav", () => ({
  default: () => <div>Navigation</div>,
}));

vi.mock("../../frontend/src/pages/DashboardPage", () => ({
  default: () => <div>Dashboard content</div>,
}));

vi.mock("../../frontend/src/pages/LoginPage", () => ({
  default: () => <div>Login form</div>,
}));

describe("App login redirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, "", "/login");

    vi.mocked(api.me).mockResolvedValue({
      role: "admin",
      user_id: "test-instructor",
    });
  });

  it("redirects an already signed-in instructor to the dashboard", async () => {
    render(<App />);

    expect(await screen.findByText("Dashboard content")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByText("Login form")).not.toBeInTheDocument();
    });
  });
});

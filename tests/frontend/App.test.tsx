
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

const sessionsPage = vi.hoisted(() => {
  let finishLoading = () => {};
  const loaded = new Promise<void>((resolve) => {
    finishLoading = resolve;
  });
  return { loaded, finishLoading };
});

vi.mock("../../frontend/src/pages/SessionsPage", async () => {
  await sessionsPage.loaded;
  return { default: () => <div>Sessions content</div> };
});

const studentsPageLoaded = vi.hoisted(() => vi.fn());

vi.mock("../../frontend/src/pages/StudentsPage", () => {
  studentsPageLoaded();
  return { default: () => <div>Students content</div> };
});

describe("App login redirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, "", "/login");

    vi.mocked(api.me).mockResolvedValue({
      role: "admin",
     user_id: 123,
    });
  });

  it("redirects an already signed-in instructor to the dashboard", async () => {
    render(<App />);

    expect(await screen.findByText("Dashboard content")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByText("Login form")).not.toBeInTheDocument();
    });
  });


it("shows a 404 page for unknown routes instead of redirecting", async () => {
  vi.mocked(api.me).mockRejectedValue(new Error("Unauthorized"));
  window.history.pushState({}, "", "/this-page-does-not-exist");

  render(<App />);

  expect(
    await screen.findByRole("heading", { name: "404" })
  ).toBeInTheDocument();

  expect(
    screen.getByRole("heading", { name: "Page Not Found" })
  ).toBeInTheDocument();

  expect(
    screen.getByRole("link", { name: "Back to Dashboard" })
  ).toHaveAttribute("href", "/dashboard");

  expect(window.location.pathname).toBe("/this-page-does-not-exist");
});

});

describe("App instructor pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps the navigation visible while a page loads, then shows the page", async () => {
    window.history.pushState({}, "", "/sessions");
    vi.mocked(api.me).mockResolvedValue({ role: "admin", user_id: 123 });

    render(<App />);

    expect(await screen.findByRole("status")).toHaveTextContent("Loading...");
    expect(screen.getByText("Navigation")).toBeInTheDocument();
    expect(screen.queryByText("Sessions content")).not.toBeInTheDocument();

    sessionsPage.finishLoading();

    expect(await screen.findByText("Sessions content")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("Navigation")).toBeInTheDocument();
  });

  it("sends a signed-out visitor to login without loading the page", async () => {
    window.history.pushState({}, "", "/students");
    vi.mocked(api.me).mockResolvedValue({ role: null, user_id: null });

    render(<App />);

    expect(await screen.findByText("Login form")).toBeInTheDocument();
    expect(studentsPageLoaded).not.toHaveBeenCalled();
  });
});

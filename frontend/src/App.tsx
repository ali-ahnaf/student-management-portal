
import React, { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import type { MeResponse, Role } from "portal-shared";
import { api } from "./api";
import AttendancePage from "./pages/AttendancePage";
import ExamPage from "./pages/ExamPage";
import LoginPage from "./pages/LoginPage";
import NotFoundPage from "./pages/NotFoundPage";
import OnboardingPage from "./pages/OnboardingPage";
import MyAttendancePage from "./pages/MyAttendancePage";
import Nav from "./components/Nav";
import ErrorBoundary from "./components/ErrorBoundary";
import StudentAssignmentsPage from "./pages/StudentAssignmentsPage";
import StudentAssignmentDetailPage from "./pages/StudentAssignmentDetailPage";
import PageTitle from "./components/PageTitle";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const SessionsPage = lazy(() => import("./pages/SessionsPage"));
const StudentsPage = lazy(() => import("./pages/StudentsPage"));
const SemestersPage = lazy(() => import("./pages/SemestersPage"));
const ExamsPage = lazy(() => import("./pages/ExamsPage"));
const ExamSubmissionsPage = lazy(() => import("./pages/ExamSubmissionsPage"));
const AssignmentsPage = lazy(() => import("./pages/AssignmentsPage"));
const CheckpointsPage = lazy(() => import("./pages/CheckpointsPage"));
const CourseContentPage = lazy(() => import("./pages/CourseContentPage"));
const ExamAnalysisPage = lazy(() => import("./pages/ExamAnalysisPage"));

function ProtectedRoute({
  role,
  children,
}: {
  role: Role | null | undefined;
  children: ReactNode;
}) {
  if (role === undefined) return <p>Loading...</p>;
  if (role !== "admin") return <Navigate to="/login" replace />;
  return (
    <>
      <Nav />
      <Suspense fallback={<div className="page"><p role="status">Loading...</p></div>}>
        {children}
      </Suspense>
    </>
  );
}

function StudentRoute({
  me,
  children,
}: {
  me: MeResponse | null | undefined;
  children: ReactNode;
}) {
  if (me === undefined) return <p>Loading...</p>;
  if (me?.role !== "student") return <Navigate to="/login" replace />;
  if (!me.student) return <Navigate to="/onboarding" replace />;
  return (
    <>
      <Nav student />
      {children}
    </>
  );
}

export default function App() {
  const [me, setMe] = useState<MeResponse | null>();

  useEffect(() => {
    api
      .me()
      .then(setMe)
      .catch(() => setMe(null));
  }, []);

  const role = me?.role;

  return (
    <BrowserRouter>
      <ErrorBoundary>
        <PageTitle />

        <a className="skip-link" href="#main-content">
          Skip to content
        </a>

        <Routes>
          <Route
            path="/attendance"
            element={
              <StudentRoute me={me}>
                <AttendancePage />
              </StudentRoute>
            }
          />

          <Route
            path="/my-attendance"
            element={
              <StudentRoute me={me}>
                <MyAttendancePage />
              </StudentRoute>
            }
          />

          <Route
            path="/onboarding"
            element={
              me === undefined ? (
                <p>Loading...</p>
              ) : me?.role === "student" && !me.student ? (
                <>
                  <Nav student />
                  <OnboardingPage />
                </>
              ) : (
                <Navigate
                  to={me?.role === "admin" ? "/dashboard" : "/login"}
                  replace
                />
              )
            }
          />

          <Route
            path="/me/assignments"
            element={
              <>
                <Nav />
                <StudentAssignmentsPage />
              </>
            }
          />

          <Route
            path="/me/assignments/:id"
            element={
              <>
                <Nav />
                <StudentAssignmentDetailPage />
              </>
            }
          />

          <Route path="/exam/:token" element={<ExamPage />} />

          <Route
            path="/login"
            element={
              me === undefined ? (
                <p>Loading...</p>
              ) : me?.role === "admin" ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <main>
                  <LoginPage
                    onLogin={async () => {
                      const currentUser = await api.me();
                      setMe(currentUser);
                    }}
                  />
                </main>
              )
            }
          />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute role={role}>
                <DashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/sessions"
            element={
              <ProtectedRoute role={role}>
                <SessionsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/students"
            element={
              <ProtectedRoute role={role}>
                <StudentsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/semesters"
            element={
              <ProtectedRoute role={role}>
                <SemestersPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/exams"
            element={
              <ProtectedRoute role={role}>
                <ExamsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/exams/:id/submissions"
            element={
              <ProtectedRoute role={role}>
                <ExamSubmissionsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/assignments"
            element={
              <ProtectedRoute role={role}>
                <AssignmentsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/checkpoints"
            element={
              <ProtectedRoute role={role}>
                <CheckpointsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/content"
            element={
              <ProtectedRoute role={role}>
                <CourseContentPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/exams/:id/analysis"
            element={
              <ProtectedRoute role={role}>
                <ExamAnalysisPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  );
}


import { useEffect } from 'react';
import { matchPath, useLocation } from 'react-router-dom';

const APP_NAME = 'CSE 3100 Portal';

const PAGE_TITLES: Record<string, string> = {
  '/attendance': 'Attendance',
  '/exam/:token': 'Exam',
  '/login': 'Login',
  '/dashboard': 'Dashboard',
  '/sessions': 'Sessions',
  '/students': 'Students',
  '/semesters': 'Semesters',
  '/exams': 'Exams',
  '/exams/:id/submissions': 'Exam Submissions',
  '/exams/:id/analysis': 'Exam Analysis',
  '/assignments': 'Assignments',
  '/content': 'Course Content',
  '/my-attendance': 'My Attendance',
  '/onboarding': 'Onboarding',
  '/me/assignments': 'My Assignments',
  '/me/assignments/:id': 'Assignment Details',
};

export default function PageTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    const pattern = Object.keys(PAGE_TITLES).find((path) => matchPath(path, pathname));
    document.title = pattern ? `${PAGE_TITLES[pattern]} | ${APP_NAME}` : APP_NAME;
  }, [pathname]);

  return null;
}

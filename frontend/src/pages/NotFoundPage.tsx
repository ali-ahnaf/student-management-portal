
import React from "react";
import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div className="centered-card">
      <h1>404</h1>
      <h2>Page Not Found</h2>
      <p>
        Sorry, the page you are looking for does not exist.
      </p>
      <Link className="btn-ghost" to="/dashboard">
        Back to Dashboard
      </Link>
    </div>
  );
}

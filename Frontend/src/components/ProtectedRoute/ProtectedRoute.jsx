import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getDashboardPathByRole } from '../../services/authService';

function ProtectedRoute({ allowedRoles, children }) {
  const { isAuthenticated, user, loading, error } = useAuth();
  const location = useLocation();

  if (loading) return <p className="section container">Restoring session…</p>;
  if (error)
    return (
      <p className="section container" role="alert">
        {error} <button onClick={() => window.location.reload()}>Retry</button>
      </p>
    );
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPathByRole(user.role)} replace />;
  }

  return children;
}

export default ProtectedRoute;

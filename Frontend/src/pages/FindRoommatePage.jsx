import React from 'react';
import { Link } from 'react-router-dom';
import FindRoommateSection from '../components/FindRoommateSection/FindRoommateSection';
import { useAuth } from '../context/AuthContext';

function FindRoommatePage() {
  const { isAuthenticated, user } = useAuth();

  return (
    <>
      <div className="page-banner">
        <div className="container">
          <h1>Find Someone You Can Connect With</h1>
          <p>
            Browse profiles of working professionals, students, and young adults
            aged 18–30 with compatible habits and budgets.
          </p>
          <div style={{ marginTop: 14 }}>
            {isAuthenticated && user?.role === 'user' ? (
              <Link to="/user-dashboard?tab=find-roommates" className="btn btn-primary">
                Open Personalized Dashboard Matching
              </Link>
            ) : (
              <Link
                to="/login"
                state={{ from: '/user-dashboard?tab=find-roommates' }}
                className="btn btn-primary"
              >
                Log In for Personalized Compatibility &amp; Match Requests
              </Link>
            )}
          </div>
        </div>
      </div>
      <FindRoommateSection />
    </>
  );
}

export default FindRoommatePage;

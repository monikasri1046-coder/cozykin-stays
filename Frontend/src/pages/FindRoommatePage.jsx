import React from 'react';
import FindRoommateSection from '../components/FindRoommateSection/FindRoommateSection';

function FindRoommatePage() {
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <h1>Find Someone You Can Connect With</h1>
          <p>
            Browse profiles of working professionals, students, and young adults
            aged 18–30 with compatible habits and budgets.
          </p>
        </div>
      </div>
      <FindRoommateSection />
    </>
  );
}

export default FindRoommatePage;

import React from 'react';
import SafetySection from '../components/SafetySection/SafetySection';

function SafetyPage() {
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <h1>Safety &amp; Verification</h1>
          <p>
            Learn how Cozykin Stays promotes transparent listings, safe communication, and smart
            roommate meetups.
          </p>
        </div>
      </div>
      <SafetySection showLearnMore={false} />
    </>
  );
}

export default SafetyPage;

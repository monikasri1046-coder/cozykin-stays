import React from 'react';
import './AuthPages.css';

function LegalPage({ title, subtitle, type }) {
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
      </div>

      <section className="section section-alt">
        <div className="container">
          <div className="legal-card">
            {type === 'privacy' ? (
              <>
                <h2>1. Information We Collect</h2>
                <p>
                  Cozykin Stays collects basic profile details you provide during
                  registration—such as your name, email address, age group (18–40),
                  occupation, budget range, and lifestyle preferences—to help match
                  you with compatible accommodations and roommates.
                </p>
                <h2>2. How We Use Your Information</h2>
                <p>
                  Your details are used solely to personalize search results,
                  display your roommate profile when you choose to list it, and
                  support safe communication between room seekers and providers.
                </p>
                <h2>3. Safety &amp; Control</h2>
                <p>
                  You can update your profile, hide your listing, or block/report
                  any user at any time. Verification badges are displayed only
                  when verification checks have been completed.
                </p>
              </>
            ) : (
              <>
                <h2>1. Eligibility</h2>
                <p>
                  Cozykin Stays is designed for individuals aged 18–40, including
                  working professionals, students, fresh graduates, and young
                  adults seeking shared or private accommodation.
                </p>
                <h2>2. Accurate Listings &amp; Profiles</h2>
                <p>
                  Users agree to provide truthful information regarding monthly
                  rent, facilities, availability, and personal lifestyle
                  preferences.
                </p>
                <h2>3. Responsible Conduct</h2>
                <p>
                  Always inspect accommodations in person, review rental
                  agreements carefully, and follow safe meetup practices before
                  transferring deposits or signing leases.
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

export default LegalPage;

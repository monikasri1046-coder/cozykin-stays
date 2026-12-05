import React from 'react';
import ContactSection from '../components/ContactSection/ContactSection';

function ContactPage() {
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <h1>Contact Us</h1>
          <p>
            Reach out to the Cozykin Stays team for support, feedback, or partnership
            inquiries.
          </p>
        </div>
      </div>
      <ContactSection />
    </>
  );
}

export default ContactPage;

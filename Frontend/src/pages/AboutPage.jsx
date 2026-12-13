import React from 'react';
import AboutSection from '../components/AboutSection/AboutSection';
import HowItWorksSection from '../components/HowItWorksSection/HowItWorksSection';

function AboutPage() {
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <h1>About Cozykin Stays</h1>
          <p>
            Making accommodation search and roommate matching simple, affordable,
            and inclusive for young adults aged 18–40.
          </p>
        </div>
      </div>
      <AboutSection />
      <HowItWorksSection />
    </>
  );
}

export default AboutPage;

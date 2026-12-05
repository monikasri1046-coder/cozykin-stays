import React from 'react';
import Hero from '../components/Hero/Hero';
import AboutSection from '../components/AboutSection/AboutSection';
import FindRoomSection from '../components/FindRoomSection/FindRoomSection';
import FindRoommateSection from '../components/FindRoommateSection/FindRoommateSection';
import HowItWorksSection from '../components/HowItWorksSection/HowItWorksSection';
import SafetySection from '../components/SafetySection/SafetySection';
import LocationSection from '../components/LocationSection/LocationSection';
import ContactSection from '../components/ContactSection/ContactSection';

function HomePage() {
  return (
    <>
      <Hero />
      <AboutSection />
      <FindRoomSection />
      <FindRoommateSection />
      <HowItWorksSection />
      <SafetySection showLearnMore={true} />
      <LocationSection />
      <ContactSection />
    </>
  );
}

export default HomePage;

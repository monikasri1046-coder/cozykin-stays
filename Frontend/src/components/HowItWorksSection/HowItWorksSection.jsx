import React from 'react';
import { UserPlus, Search, MessageCircle, Home } from 'lucide-react';
import './HowItWorksSection.css';

function HowItWorksSection() {
  const steps = [
    {
      step: '01',
      title: 'Register',
      description: 'Create your personal account.',
      detail:
        'Set up your profile with your age, occupation, budget range, and lifestyle preferences in minutes.',
      icon: <UserPlus size={28} />,
    },
    {
      step: '02',
      title: 'Explore',
      description: 'Search for accommodation or compatible roommates.',
      detail:
        'Filter rooms, apartments, and potential roommates by city, area, furnishing, and monthly budget.',
      icon: <Search size={28} />,
    },
    {
      step: '03',
      title: 'Connect',
      description: 'Communicate with accommodation providers or potential roommates.',
      detail:
        'Use safe communication practices to discuss expectations, schedules, and house rules.',
      icon: <MessageCircle size={28} />,
    },
    {
      step: '04',
      title: 'Settle In',
      description: 'Choose your preferred accommodation and get started.',
      detail:
        'Finalize your living arrangement with confidence and enjoy a comfortable shared or private space.',
      icon: <Home size={28} />,
    },
  ];

  return (
    <section className="section section-alt" id="how-it-works">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">Simple Process</span>
          <h2 className="section-title">How Cozykin Stays Works</h2>
          <p className="section-subtitle">
            Four straightforward steps to help young adults find their ideal space
            or compatible roommate without the usual stress.
          </p>
        </div>

        <div className="steps-grid">
          {steps.map((item) => (
            <div className="step-card" key={item.step}>
              <div className="step-top">
                <div className="step-icon">{item.icon}</div>
                <span className="step-number">{item.step}</span>
              </div>
              <h3>{item.title}</h3>
              <p className="step-lead">{item.description}</p>
              <p className="step-detail">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default HowItWorksSection;

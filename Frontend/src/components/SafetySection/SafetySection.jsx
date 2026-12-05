import React from 'react';
import { Link } from 'react-router-dom';
import {
  UserCheck,
  Building2,
  FileText,
  Lock,
  Flag,
  Lightbulb,
  ArrowRight,
} from 'lucide-react';
import './SafetySection.css';

function SafetySection({ showLearnMore = true }) {
  const safetyFeatures = [
    {
      icon: <UserCheck size={22} />,
      title: 'User Profile Verification',
      text: 'Members can complete optional identity checks; verified badges are shown only after review.',
    },
    {
      icon: <Building2 size={22} />,
      title: 'Accommodation Listing Verification',
      text: 'Listings undergo quality checks to help reduce misleading photos or inaccurate availability.',
    },
    {
      icon: <FileText size={22} />,
      title: 'Transparent Accommodation Details',
      text: 'Clear breakdown of monthly rent, sharing options, furnishing, and available facilities.',
    },
    {
      icon: <Lock size={22} />,
      title: 'Safe Communication Practices',
      text: 'Keep initial conversations on the platform before sharing personal phone numbers or documents.',
    },
    {
      icon: <Flag size={22} />,
      title: 'Report and Block Options',
      text: 'Quickly report suspicious listings or block users who violate community guidelines.',
    },
    {
      icon: <Lightbulb size={22} />,
      title: 'Safety Tips for Meeting Roommates',
      text: 'Meet in public places first, bring a friend when touring properties, and verify lease terms.',
    },
  ];

  return (
    <section className="section safety-section" id="safety">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">Trust &amp; Transparency</span>
          <h2 className="section-title">Your Safety Is Our Priority</h2>
          <p className="section-subtitle">
            Cozykin Stays aims to create a trustworthy environment where users can
            search for accommodation and connect with potential roommates
            confidently.
          </p>
        </div>

        <div className="safety-grid">
          {safetyFeatures.map((item) => (
            <div className="safety-card" key={item.title}>
              <div className="safety-icon">{item.icon}</div>
              <div>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            </div>
          ))}
        </div>

        {showLearnMore && (
          <div className="safety-cta">
            <Link to="/safety" className="btn btn-navy">
              Learn More
              <ArrowRight size={18} />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

export default SafetySection;

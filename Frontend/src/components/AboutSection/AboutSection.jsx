import React from 'react';
import { Briefcase, GraduationCap, Compass, ShieldCheck } from 'lucide-react';
import './AboutSection.css';

function AboutSection() {
  const highlights = [
    {
      icon: <Briefcase size={24} />,
      title: 'Working Professionals',
      text: 'Find quiet, well-connected apartments near business hubs and transit.',
    },
    {
      icon: <GraduationCap size={24} />,
      title: 'College & Grad Students',
      text: 'Discover budget-friendly rooms and shared spaces close to campuses.',
    },
    {
      icon: <Compass size={24} />,
      title: 'City Relocators (18–30)',
      text: 'Settle into a new city faster by connecting with compatible young adults.',
    },
    {
      icon: <ShieldCheck size={24} />,
      title: 'Transparent Choices',
      text: 'Clear rent details, real lifestyle preferences, and safety-first tools.',
    },
  ];

  return (
    <section className="section about-section" id="about">
      <div className="container about-grid">
        <div className="about-text-col">
          <span className="section-badge">Who We Are</span>
          <h2 className="section-title">About Cozykin Stays</h2>
          <p className="about-description">
            Cozykin Stays is a smart accommodation search and roommate connectivity
            platform designed for individuals aged 18–30. Whether you are a
            student, working professional, fresh graduate, or young individual
            relocating to a new city, Cozykin Stays helps you find suitable
            accommodation and compatible roommates. Our goal is to make
            accommodation searching easier, more affordable, and more convenient
            through a user-friendly digital platform.
          </p>
        </div>

        <div className="about-cards-col">
          {highlights.map((item) => (
            <div className="about-card" key={item.title}>
              <div className="about-card-icon">{item.icon}</div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default AboutSection;

import React from 'react';
import { Link } from 'react-router-dom';
import { Search, Users } from 'lucide-react';
import './Hero.css';

function Hero() {
  return (
    <section className="hero-section">
      <div className="hero-overlay" />
      <div className="container hero-content">
        <span className="hero-pill">For Young Adults Aged 18–30</span>
        <h1 className="hero-title">
          Find Your Perfect Space. Connect With the Right Roommate.
        </h1>
        <p className="hero-description">
          Looking for a comfortable place to stay or someone to share your living
          space with? Cozykin Stays makes accommodation searching and roommate
          connectivity simple, convenient, and reliable. Discover affordable rooms
          and connect with compatible people based on your preferences and
          lifestyle.
        </p>

        <div className="hero-actions">
          <Link to="/find-room" className="btn btn-primary hero-btn">
            <Search size={18} />
            Find a Room
          </Link>
          <Link to="/find-roommate" className="btn btn-outline-white hero-btn">
            <Users size={18} />
            Find a Roommate
          </Link>
        </div>

        <div className="hero-highlights">
          <div className="highlight-item">
            <strong>18–30</strong>
            <span>Tailored Community</span>
          </div>
          <div className="highlight-divider" />
          <div className="highlight-item">
            <strong>6+ Cities</strong>
            <span>Prime Neighborhoods</span>
          </div>
          <div className="highlight-divider" />
          <div className="highlight-item">
            <strong>Smart Match</strong>
            <span>Budget & Lifestyle</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Hero;

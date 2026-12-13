import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './Hero.css';

function Hero() {
  const { isAuthenticated, user, getDashboardPath } = useAuth();
  const navigate = useNavigate();

  const findRoomTarget =
    isAuthenticated && user?.role === 'user'
      ? '/user-dashboard?tab=find-rooms'
      : '/find-room';

  const handleFindRoommateClick = () => {
    if (!isAuthenticated) {
      navigate('/login', {
        state: { from: '/user-dashboard?tab=find-roommates' },
      });
      return;
    }
    navigate(
      user?.role === 'user'
        ? '/user-dashboard?tab=find-roommates'
        : getDashboardPath()
    );
  };

  return (
    <section className="hero-section">
      <div className="hero-overlay" />
      <div className="container hero-content">
        <span className="hero-pill">For Young Adults Aged 18–40</span>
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
          <Link to={findRoomTarget} className="btn btn-primary hero-btn">
            <Search size={18} />
            Find a Room
          </Link>
          <button
            type="button"
            onClick={handleFindRoommateClick}
            className="btn btn-outline-white hero-btn"
          >
            <Users size={18} />
            Find a Roommate
          </button>
        </div>

        <div className="hero-highlights">
          <div className="highlight-item">
            <strong>18–40</strong>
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

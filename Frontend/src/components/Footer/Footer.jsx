import React from 'react';
import { Link } from 'react-router-dom';
import { Facebook, Instagram, Twitter, Linkedin } from 'lucide-react';
import './Footer.css';

function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-grid">
        {/* Brand Info */}
        <div className="footer-brand-col">
          <Link to="/" className="footer-logo">
            <span className="footer-logo-icon" aria-hidden="true">
              <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="36" height="36" rx="10" fill="#14B8A6" />
                <path
                  d="M18 7L7 16.2V28.5C7 29.05 7.45 29.5 8 29.5H14.5V22C14.5 21.17 15.17 20.5 16 20.5H20C20.83 20.5 21.5 21.17 21.5 22V29.5H28C28.55 29.5 29 29.05 29 28.5V16.2L18 7Z"
                  fill="#0F2942"
                />
              </svg>
            </span>
            <span>Cozykin Stays</span>
          </Link>
          <p className="footer-desc">
            A smart accommodation search and roommate connectivity platform built for young adults
            aged 18–40—helping working professionals, students, and fresh graduates find affordable
            spaces and compatible roommates.
          </p>
          <div className="footer-socials">
            <a href="#facebook" aria-label="Facebook" onClick={(e) => e.preventDefault()}>
              <Facebook size={18} />
            </a>
            <a href="#instagram" aria-label="Instagram" onClick={(e) => e.preventDefault()}>
              <Instagram size={18} />
            </a>
            <a href="#twitter" aria-label="Twitter" onClick={(e) => e.preventDefault()}>
              <Twitter size={18} />
            </a>
            <a href="#linkedin" aria-label="LinkedIn" onClick={(e) => e.preventDefault()}>
              <Linkedin size={18} />
            </a>
          </div>
        </div>

        {/* Quick Links */}
        <div className="footer-links-col">
          <h4>Quick Links</h4>
          <ul>
            <li>
              <Link to="/find-room">Find Room</Link>
            </li>
            <li>
              <Link to="/find-roommate">Find Roommate</Link>
            </li>
            <li>
              <Link to="/about">About Us</Link>
            </li>
            <li>
              <Link to="/contact">Contact Us</Link>
            </li>
          </ul>
        </div>

        {/* Explore */}
        <div className="footer-links-col">
          <h4>Explore</h4>
          <ul>
            <li>
              <Link to="/how-it-works">How It Works</Link>
            </li>
            <li>
              <Link to="/safety">Safety &amp; Verification</Link>
            </li>
            <li>
              <Link to="/location">Location Search</Link>
            </li>
            <li>
              <Link to="/register">Create Account</Link>
            </li>
          </ul>
        </div>

        {/* Legal */}
        <div className="footer-links-col">
          <h4>Legal &amp; Support</h4>
          <ul>
            <li>
              <Link to="/privacy-policy">Privacy Policy</Link>
            </li>
            <li>
              <Link to="/terms">Terms and Conditions</Link>
            </li>
            <li>
              <Link to="/login">Member Login</Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="container footer-bottom-inner">
          <p>&copy; {new Date().getFullYear()} Cozykin Stays. All rights reserved.</p>
          <p>Designed for room seekers &amp; young adults aged 18–40.</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;

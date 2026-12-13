import React, { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './Navbar.css';

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { isAuthenticated, getDashboardPath, logout } = useAuth();
  const navigate = useNavigate();

  const closeMenu = () => setMenuOpen(false);

  const handleLogout = async () => {
    closeMenu();
    try { await logout(); } catch (error) { window.alert(error.message); return; }
    navigate('/login', { replace: true });
  };

  const navItems = [
    { label: 'Home', path: '/' },
    { label: 'About Us', path: '/about' },
    { label: 'Find Room', path: '/find-room' },
    { label: 'Find Roommate', path: '/find-roommate' },
    { label: 'How It Works', path: '/how-it-works' },
    { label: 'Safety & Verification', path: '/safety' },
    { label: 'Contact Us', path: '/contact' },
    { label: 'Location', path: '/location' },
  ];

  return (
    <header className="navbar-header">
      <div className="container navbar-container">
        {/* Left: Logo & Brand Name */}
        <Link to="/" className="navbar-brand" onClick={closeMenu}>
          <span className="brand-logo" aria-hidden="true">
            <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="36" height="36" rx="10" fill="#0F2942" />
              <path
                d="M18 7L7 16.2V28.5C7 29.05 7.45 29.5 8 29.5H14.5V22C14.5 21.17 15.17 20.5 16 20.5H20C20.83 20.5 21.5 21.17 21.5 22V29.5H28C28.55 29.5 29 29.05 29 28.5V16.2L18 7Z"
                fill="#2DD4BF"
              />
              <circle cx="18" cy="14.5" r="2.2" fill="#0F2942" />
            </svg>
          </span>
          <span className="brand-name">Cozykin Stays</span>
        </Link>

        {/* Mobile Toggle */}
        <button
          type="button"
          className="navbar-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>

        {/* Right: Navigation Links & Auth Buttons */}
        <nav className={`navbar-nav ${menuOpen ? 'open' : ''}`}>
          <ul className="nav-links">
            {navItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  onClick={closeMenu}
                  className={({ isActive }) =>
                    isActive ? 'nav-link active' : 'nav-link'
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="nav-auth">
            {isAuthenticated ? (
              <>
                <Link
                  to={getDashboardPath()}
                  className="btn-nav-register"
                  onClick={closeMenu}
                >
                  Dashboard
                </Link>
                <button
                  type="button"
                  className="btn-nav-login"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-nav-login" onClick={closeMenu}>
                  Login
                </Link>
                <Link to="/register" className="btn-nav-register" onClick={closeMenu}>
                  Register
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;

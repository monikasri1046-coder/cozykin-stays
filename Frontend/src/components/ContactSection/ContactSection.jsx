import { apiRequest, isApiEnabled } from '../../services/apiClient';
import React, { useState } from 'react';
import { Mail, Phone, MapPin, Clock, Send, CheckCircle2 } from 'lucide-react';
import './ContactSection.css';

function ContactSection() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(false);
    setError('');
    if (isApiEnabled()) {
      setBusy(true);
      try {
        await apiRequest('/api/contact', { method: 'POST', body: formData });
      } catch (err) {
        setError(err.message);
        return;
      } finally {
        setBusy(false);
      }
    }
    setSubmitted(true);
    setFormData({
      name: '',
      email: '',
      phone: '',
      subject: '',
      message: '',
    });
  };

  return (
    <section className="section contact-section" id="contact">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">Get In Touch</span>
          <h2 className="section-title">Contact Us</h2>
          <p className="section-subtitle">
            Have questions about listings, roommate matching, or safety? Send us a message and our
            support team will get back to you.
          </p>
        </div>

        <div className="contact-grid">
          {/* Contact Information */}
          <div className="contact-info-card">
            <h3>Contact Information</h3>
            <p className="contact-info-note">
              Sample contact details shown below can be updated anytime once your backend or support
              desk is connected.
            </p>

            <div className="contact-info-list">
              <div className="contact-info-item">
                <span className="contact-icon">
                  <Mail size={20} />
                </span>
                <div>
                  <strong>Email Address</strong>
                  <span>support@cozykinstays.example.com</span>
                </div>
              </div>

              <div className="contact-info-item">
                <span className="contact-icon">
                  <Phone size={20} />
                </span>
                <div>
                  <strong>Phone Number</strong>
                  <span>+91 98765 43210</span>
                </div>
              </div>

              <div className="contact-info-item">
                <span className="contact-icon">
                  <MapPin size={20} />
                </span>
                <div>
                  <strong>Office Location</strong>
                  <span>42 Residency Road, Indiranagar, Bengaluru 560038</span>
                </div>
              </div>

              <div className="contact-info-item">
                <span className="contact-icon">
                  <Clock size={20} />
                </span>
                <div>
                  <strong>Support Hours</strong>
                  <span>Mon – Sat, 9:00 AM – 7:00 PM</span>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <form className="contact-form-card" onSubmit={handleSubmit}>
            {error && <p role="alert">{error}</p>}
            {submitted && (
              <div className="contact-success">
                <CheckCircle2 size={20} />
                <span>Thank you for reaching out! Your message has been received.</span>
              </div>
            )}

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="contact-name">Name</label>
                <input
                  id="contact-name"
                  name="name"
                  type="text"
                  required
                  placeholder="Your full name"
                  value={formData.name}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="contact-email">Email Address</label>
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={formData.email}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="contact-phone">Phone Number</label>
                <input
                  id="contact-phone"
                  name="phone"
                  type="tel"
                  required
                  placeholder="+91 90000 00000"
                  value={formData.phone}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="contact-subject">Subject</label>
                <input
                  id="contact-subject"
                  name="subject"
                  type="text"
                  required
                  placeholder="Room inquiry, roommate help, etc."
                  value={formData.subject}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="contact-message">Message</label>
              <textarea
                id="contact-message"
                name="message"
                rows="4"
                required
                placeholder="Write your message here..."
                value={formData.message}
                onChange={handleChange}
              />
            </div>

            <button disabled={busy} type="submit" className="btn btn-primary contact-submit-btn">
              <Send size={18} />
              Submit Message
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

export default ContactSection;

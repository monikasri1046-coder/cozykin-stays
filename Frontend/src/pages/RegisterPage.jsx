import React, { useState, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { savePendingRegistration } from '../services/otpService';
import { checkDuplicateUser, saveUserConsent } from '../services/securityPrivacyService';
import {
  User,
  Calendar,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  Briefcase,
  FileText,
  Users,
  Camera,
  X,
  UserPlus,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import './AuthPages.css';
import './Register.css';

const INITIAL_FORM_DATA = {
  fullName: '',
  dob: '',
  email: '',
  mobile: '',
  password: '',
  confirmPassword: '',
  userCategory: '',
  occupationDetails: '',
  gender: '',
  termsAccepted: false,
  privacyAccepted: false,
};

const USER_CATEGORIES = [
  'Student',
  'Working Professional',
  'Fresh Graduate',
  'Self-Employed',
  'Other',
];

const GENDER_OPTIONS = ['Male', 'Female', 'Other', 'Prefer not to say'];

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateExactAge(dobString, referenceDate = new Date()) {
  if (!dobString) {
    return { valid: false, isFuture: false, age: null };
  }

  const parts = dobString.split('-');
  if (parts.length !== 3) {
    return { valid: false, isFuture: false, age: null };
  }

  const birthYear = Number(parts[0]);
  const birthMonth = Number(parts[1]);
  const birthDay = Number(parts[2]);

  if (!birthYear || !birthMonth || !birthDay) {
    return { valid: false, isFuture: false, age: null };
  }

  const birthDate = new Date(birthYear, birthMonth - 1, birthDay);
  if (
    birthDate.getFullYear() !== birthYear ||
    birthDate.getMonth() !== birthMonth - 1 ||
    birthDate.getDate() !== birthDay
  ) {
    return { valid: false, isFuture: false, age: null };
  }

  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  if (birthDate > today) {
    return { valid: false, isFuture: true, age: null };
  }

  let age = today.getFullYear() - birthYear;
  const monthDiff = today.getMonth() - (birthMonth - 1);
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDay)) {
    age -= 1;
  }

  return { valid: true, isFuture: false, age };
}

function validatePassword(password) {
  if (!password) return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(password)) return 'Password must include at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must include at least one lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must include at least one number.';
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include at least one special character.';
  }
  return '';
}

function validateAllFields(data, photoError) {
  const errs = {};

  const trimmedName = data.fullName.trim();
  if (!trimmedName) {
    errs.fullName = 'Full Name is required.';
  } else if (trimmedName.length < 2) {
    errs.fullName = 'Please enter a valid full name (at least 2 characters).';
  }

  if (!data.dob) {
    errs.dob = 'Date of Birth is required.';
  } else {
    const dobResult = calculateExactAge(data.dob);
    if (dobResult.isFuture) {
      errs.dob = 'Date of Birth cannot be in the future.';
    } else if (!dobResult.valid) {
      errs.dob = 'Please enter a valid Date of Birth.';
    }
  }

  const trimmedEmail = data.email.trim();
  if (!trimmedEmail) {
    errs.email = 'Email Address is required.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errs.email = 'Please enter a valid email address.';
  }

  const trimmedMobile = data.mobile.trim();
  if (!trimmedMobile) {
    errs.mobile = 'Mobile Number is required.';
  } else if (!/^[6-9]\d{9}$/.test(trimmedMobile)) {
    errs.mobile = 'Enter a valid 10-digit Indian mobile number (starting with 6–9).';
  }

  const passwordErr = validatePassword(data.password);
  if (passwordErr) {
    errs.password = passwordErr;
  }

  if (!data.confirmPassword) {
    errs.confirmPassword = 'Please confirm your password.';
  } else if (data.confirmPassword !== data.password) {
    errs.confirmPassword = 'Passwords do not match.';
  }

  if (!data.userCategory) {
    errs.userCategory = 'Please select a user category.';
  }

  if (!data.occupationDetails.trim()) {
    errs.occupationDetails = 'Occupation Details are required.';
  }

  if (!data.gender) {
    errs.gender = 'Please select your gender.';
  }

  if (photoError) {
    errs.profilePhoto = photoError;
  }

  if (!data.termsAccepted) {
    errs.termsAccepted = 'You must agree to the Terms and Conditions.';
  }

  if (!data.privacyAccepted) {
    errs.privacyAccepted = 'You must agree to the Privacy Policy.';
  }

  return errs;
}

function RegisterPage() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  const [calculatedAge, setCalculatedAge] = useState(null);
  const [isAgeEligible, setIsAgeEligible] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [profilePhoto, setProfilePhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoError, setPhotoError] = useState('');

  const [submitSuccess, setSubmitSuccess] = useState('');
  const [submitError, setSubmitError] = useState('');

  const fileInputRef = useRef(null);
  const todayStr = useMemo(() => getTodayDateString(), []);

  const syncValidation = (nextData, nextPhotoError = photoError) => {
    const nextErrors = validateAllFields(nextData, nextPhotoError);
    setErrors(nextErrors);
    return nextErrors;
  };

  const handleFieldChange = (e) => {
    const { name, value, type, checked } = e.target;
    const nextValue = type === 'checkbox' ? checked : value;

    const nextData = {
      ...formData,
      [name]: nextValue,
    };

    setFormData(nextData);
    setTouched((prev) => ({ ...prev, [name]: true }));
    setSubmitSuccess('');
    setSubmitError('');

    if (name === 'dob') {
      if (!value) {
        setCalculatedAge(null);
        setIsAgeEligible(false);
      } else {
        const result = calculateExactAge(value);
        if (result.valid) {
          setCalculatedAge(result.age);
          setIsAgeEligible(result.age >= 18 && result.age <= 30);
        } else {
          setCalculatedAge(null);
          setIsAgeEligible(false);
        }
      }
    }

    syncValidation(nextData);
  };

  const handleBlur = (fieldName) => {
    setTouched((prev) => ({ ...prev, [fieldName]: true }));
    syncValidation(formData);
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files && e.target.files[0];
    setSubmitSuccess('');
    setSubmitError('');

    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const hasValidExt =
      lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg') || lowerName.endsWith('.png');
    const hasValidType = ALLOWED_IMAGE_TYPES.includes(file.type);

    if (!hasValidType && !hasValidExt) {
      const errMsg = 'Please upload a valid JPG, JPEG, or PNG image.';
      setProfilePhoto(null);
      setPhotoPreview('');
      setPhotoError(errMsg);
      setTouched((prev) => ({ ...prev, profilePhoto: true }));
      syncValidation(formData, errMsg);
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setProfilePhoto(file);
      setPhotoPreview(typeof reader.result === 'string' ? reader.result : '');
      setPhotoError('');
      setTouched((prev) => ({ ...prev, profilePhoto: true }));
      syncValidation(formData, '');
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setProfilePhoto(null);
    setPhotoPreview('');
    setPhotoError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    syncValidation(formData, '');
  };

  const currentErrors = validateAllFields(formData, photoError);
  const isFormValid =
    Object.keys(currentErrors).length === 0 &&
    calculatedAge !== null &&
    isAgeEligible;

  const handleSubmit = (e) => {
    e.preventDefault();

    const allTouched = Object.keys(INITIAL_FORM_DATA).reduce((acc, key) => {
      acc[key] = true;
      return acc;
    }, {});
    allTouched.profilePhoto = true;
    setTouched(allTouched);

    const validationErrors = syncValidation(formData);
    const dobCheck = calculateExactAge(formData.dob);
    const eligibleNow =
      dobCheck.valid && dobCheck.age >= 18 && dobCheck.age <= 30;

    setCalculatedAge(dobCheck.valid ? dobCheck.age : null);
    setIsAgeEligible(eligibleNow);

    if (Object.keys(validationErrors).length > 0 || !eligibleNow) {
      setSubmitSuccess('');
      setSubmitError('Please fix the highlighted fields before registering.');
      return;
    }

    const duplicateCheck = checkDuplicateUser({
      email: formData.email,
      mobile: formData.mobile,
    });
    if (duplicateCheck.hasDuplicate) {
      setSubmitSuccess('');
      setSubmitError(duplicateCheck.message);
      return;
    }

    const tempConsentId = formData.email.trim().toLowerCase();
    saveUserConsent({ userId: tempConsentId, purposeId: 'core_platform', granted: true });
    saveUserConsent({ userId: tempConsentId, purposeId: 'identity_verification', granted: true });

    setSubmitError('');
    setSubmitSuccess('Registration details validated successfully!');
    savePendingRegistration(formData);
    navigate('/otp-verification');
  };

  const handleReset = () => {
    setFormData(INITIAL_FORM_DATA);
    setErrors({});
    setTouched({});
    setCalculatedAge(null);
    setIsAgeEligible(false);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setProfilePhoto(null);
    setPhotoPreview('');
    setPhotoError('');
    setSubmitSuccess('');
    setSubmitError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const showFieldError = (field) => Boolean(touched[field] && errors[field]);

  return (
    <section className="auth-section register-section">
      <div className="auth-card register-card">
        <div className="auth-header register-header">
          <Link to="/" className="register-brand-lockup" aria-label="Cozykin Stays Home">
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

          <span className="section-badge">Ages 18–30 Eligible</span>
          <h1>Create Your Account</h1>
          <p>
            Join Cozykin Stays and discover comfortable accommodation while connecting with the
            right roommates.
          </p>
        </div>

        {submitSuccess && (
          <div className="contact-success" role="status">
            <CheckCircle2 size={18} />
            <span>{submitSuccess}</span>
          </div>
        )}

        {submitError && (
          <div className="register-banner-error" role="alert">
            <AlertCircle size={18} />
            <span>{submitError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          {/* Row 1: Full Name & Date of Birth */}
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="reg-full-name">
                Full Name <span className="required-star">*</span>
              </label>
              <div className={`input-with-icon ${showFieldError('fullName') ? 'has-error' : ''}`}>
                <User size={17} className="field-icon" aria-hidden="true" />
                <input
                  id="reg-full-name"
                  name="fullName"
                  type="text"
                  placeholder="Enter your full name"
                  value={formData.fullName}
                  onChange={handleFieldChange}
                  onBlur={() => handleBlur('fullName')}
                />
              </div>
              {showFieldError('fullName') && (
                <p className="field-error-msg">{errors.fullName}</p>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="reg-dob">
                Date of Birth <span className="required-star">*</span>
              </label>
              <div className={`input-with-icon ${showFieldError('dob') ? 'has-error' : ''}`}>
                <Calendar size={17} className="field-icon" aria-hidden="true" />
                <input
                  id="reg-dob"
                  name="dob"
                  type="date"
                  max={todayStr}
                  value={formData.dob}
                  onChange={handleFieldChange}
                  onBlur={() => handleBlur('dob')}
                />
              </div>

              {showFieldError('dob') && <p className="field-error-msg">{errors.dob}</p>}

              {calculatedAge !== null && (
                <div className="age-feedback-box">
                  <p className="calculated-age-text">Age: {calculatedAge} years</p>
                  {isAgeEligible ? (
                    <p className="age-status age-eligible" role="status">
                      <CheckCircle2 size={15} />
                      <span>You are eligible to register.</span>
                    </p>
                  ) : (
                    <p className="age-status age-ineligible" role="alert">
                      <AlertCircle size={15} />
                      <span>
                        Sorry, you are not eligible to register. Age must be between 18 and 30
                        years.
                      </span>
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Email & Mobile Number */}
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="reg-email">
                Email Address <span className="required-star">*</span>
              </label>
              <div className={`input-with-icon ${showFieldError('email') ? 'has-error' : ''}`}>
                <Mail size={17} className="field-icon" aria-hidden="true" />
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  value={formData.email}
                  onChange={handleFieldChange}
                  onBlur={() => handleBlur('email')}
                />
              </div>
              {showFieldError('email') && <p className="field-error-msg">{errors.email}</p>}
            </div>

            <div className="form-group">
              <label htmlFor="reg-mobile">
                Mobile Number <span className="required-star">*</span>
              </label>
              <div className={`input-with-icon ${showFieldError('mobile') ? 'has-error' : ''}`}>
                <Phone size={17} className="field-icon" aria-hidden="true" />
                <input
                  id="reg-mobile"
                  name="mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10-digit Indian mobile"
                  value={formData.mobile}
                  onChange={handleFieldChange}
                  onBlur={() => handleBlur('mobile')}
                />
              </div>
              {showFieldError('mobile') && <p className="field-error-msg">{errors.mobile}</p>}
            </div>
          </div>

          {/* Row 3: Password & Confirm Password */}
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="reg-password">
                Password <span className="required-star">*</span>
              </label>
              <div
                className={`input-with-icon password-input-wrap ${showFieldError('password') ? 'has-error' : ''
                  }`}
              >
                <Lock size={17} className="field-icon" aria-hidden="true" />
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Min 8 chars, A-z, 0-9, symbol"
                  value={formData.password}
                  onChange={handleFieldChange}
                  onBlur={() => handleBlur('password')}
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {showFieldError('password') && (
                <p className="field-error-msg">{errors.password}</p>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="reg-confirm-password">
                Confirm Password <span className="required-star">*</span>
              </label>
              <div
                className={`input-with-icon password-input-wrap ${showFieldError('confirmPassword') ? 'has-error' : ''
                  }`}
              >
                <Lock size={17} className="field-icon" aria-hidden="true" />
                <input
                  id="reg-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="Re-enter your password"
                  value={formData.confirmPassword}
                  onChange={handleFieldChange}
                  onBlur={() => handleBlur('confirmPassword')}
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {showFieldError('confirmPassword') && (
                <p className="field-error-msg">{errors.confirmPassword}</p>
              )}
            </div>
          </div>

          {/* Row 4: User Category & Gender */}
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="reg-category">
                User Category <span className="required-star">*</span>
              </label>
              <div
                className={`input-with-icon ${showFieldError('userCategory') ? 'has-error' : ''}`}
              >
                <Briefcase size={17} className="field-icon" aria-hidden="true" />
                <select
                  id="reg-category"
                  name="userCategory"
                  value={formData.userCategory}
                  onChange={handleFieldChange}
                  onBlur={() => handleBlur('userCategory')}
                >
                  <option value="">Select user category</option>
                  {USER_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
              {showFieldError('userCategory') && (
                <p className="field-error-msg">{errors.userCategory}</p>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="reg-gender">
                Gender <span className="required-star">*</span>
              </label>
              <div className={`input-with-icon ${showFieldError('gender') ? 'has-error' : ''}`}>
                <Users size={17} className="field-icon" aria-hidden="true" />
                <select
                  id="reg-gender"
                  name="gender"
                  value={formData.gender}
                  onChange={handleFieldChange}
                  onBlur={() => handleBlur('gender')}
                >
                  <option value="">Select gender</option>
                  {GENDER_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              {showFieldError('gender') && <p className="field-error-msg">{errors.gender}</p>}
            </div>
          </div>

          {/* Occupation Details */}
          <div className="form-group">
            <label htmlFor="reg-occupation-details">
              Occupation Details <span className="required-star">*</span>
            </label>
            <div
              className={`input-with-icon textarea-with-icon ${showFieldError('occupationDetails') ? 'has-error' : ''
                }`}
            >
              <FileText size={17} className="field-icon" aria-hidden="true" />
              <textarea
                id="reg-occupation-details"
                name="occupationDetails"
                rows={2}
                placeholder="Enter your course, profession, current occupation, or work details"
                value={formData.occupationDetails}
                onChange={handleFieldChange}
                onBlur={() => handleBlur('occupationDetails')}
              />
            </div>
            {showFieldError('occupationDetails') && (
              <p className="field-error-msg">{errors.occupationDetails}</p>
            )}
          </div>

          {/* Profile Photo */}
          <div className="form-group">
            <label htmlFor="reg-photo">Profile Photo (JPG, JPEG, PNG)</label>
            <div className="photo-upload-box">
              {photoPreview ? (
                <div className="photo-preview-row">
                  <img
                    src={photoPreview}
                    alt="Profile preview"
                    className="photo-preview-img"
                  />
                  <div className="photo-preview-info">
                    <p className="photo-file-name">
                      {profilePhoto ? profilePhoto.name : 'Selected photo'}
                    </p>
                    <div className="photo-actions">
                      <button
                        type="button"
                        className="btn-photo-change"
                        onClick={() => fileInputRef.current && fileInputRef.current.click()}
                      >
                        <Camera size={15} />
                        Change Photo
                      </button>
                      <button
                        type="button"
                        className="btn-photo-remove"
                        onClick={handleRemovePhoto}
                      >
                        <X size={15} />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <label htmlFor="reg-photo" className="photo-dropzone">
                  <Camera size={22} />
                  <span>Click to upload a profile picture (JPG, JPEG, or PNG)</span>
                </label>
              )}

              <input
                ref={fileInputRef}
                id="reg-photo"
                name="profilePhoto"
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                className="photo-file-input"
                onChange={handlePhotoChange}
              />
            </div>
            {(photoError || showFieldError('profilePhoto')) && (
              <p className="field-error-msg">{photoError || errors.profilePhoto}</p>
            )}
          </div>

          {/* Consent Checkboxes */}
          <div className="consent-group">
            <div className="consent-item">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  name="termsAccepted"
                  checked={formData.termsAccepted}
                  onChange={handleFieldChange}
                  onBlur={() => handleBlur('termsAccepted')}
                />
                <span>
                  I agree to the{' '}
                  <Link to="/terms" target="_blank" rel="noopener noreferrer">
                    Terms and Conditions
                  </Link>
                  .
                </span>
              </label>
              {showFieldError('termsAccepted') && (
                <p className="field-error-msg">{errors.termsAccepted}</p>
              )}
            </div>

            <div className="consent-item">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  name="privacyAccepted"
                  checked={formData.privacyAccepted}
                  onChange={handleFieldChange}
                  onBlur={() => handleBlur('privacyAccepted')}
                />
                <span>
                  I have read and agree to the{' '}
                  <Link to="/privacy-policy" target="_blank" rel="noopener noreferrer">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              {showFieldError('privacyAccepted') && (
                <p className="field-error-msg">{errors.privacyAccepted}</p>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="register-actions">
            <button
              type="submit"
              className="btn btn-primary register-submit-btn"
              disabled={!isFormValid}
            >
              <UserPlus size={18} />
              Register
            </button>

            <button
              type="button"
              className="btn btn-outline register-reset-btn"
              onClick={handleReset}
            >
              <RotateCcw size={17} />
              Reset
            </button>
          </div>
        </form>

        <p className="auth-footer-text">
          Already have an account? <Link to="/login">Login</Link>
        </p>
      </div>
    </section>
  );
}

export default RegisterPage;

import { isEligibleAge } from './ageEligibility';
// Rule-Based Weighted Roommate Compatibility Calculation Service
// Uses pure JavaScript conditions and mathematical weighted calculations (no AI/ML).
// Syncs with /api/preferences when VITE_API_URL is configured.

import { isApiEnabled, apiRequest } from './apiClient';

const PREFS_STORAGE_PREFIX = 'cozykin_roommate_prefs_';

export const COMPATIBILITY_WEIGHTS = {
  budget: 20,
  sleepingTime: 15,
  cleanliness: 15,
  foodHabits: 10,
  smokingPreference: 10,
  workSchedule: 10,
  noisePreference: 10,
  otherLifestyle: 10,
}; // Sum = 100%

export const DEFAULT_USER_PREFERENCES = {
  // 1. Accommodation Preferences
  budgetMin: '',
  budgetMax: '',
  preferredLocation: '',
  roomSharingPreference: '',
  bathroomPreference: '',
  acPreference: '',
  // 2. Daily Lifestyle Preferences
  sleepingTime: '',
  wakeUpTime: '',
  foodHabits: '',
  smokingPreference: '',
  drinkingPreference: '',
  cleanliness: '',
  noisePreference: '',
  // 3. Personal & Social Preferences
  visitors: '',
  pets: '',
  workSchedule: '',
  // Additional Lifestyle Preferences
  dailyRoutine: '',
  socialHabits: '',
  additionalLifestyleRequirements: '',
  // Mandatory / Non-Negotiable Flags
  mandatoryNoSmoking: false,
  mandatoryBudget: false,
  mandatoryFood: false,
};

function getStorageKey(userId) {
  return `${PREFS_STORAGE_PREFIX}${userId || 'guest'}`;
}

export function getSavedUserPreferences(userId) {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return null;
    return { ...DEFAULT_USER_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return null;
  }
}

export function saveUserPreferences(userId, prefs) {
  const payload = {
    ...DEFAULT_USER_PREFERENCES,
    ...prefs,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(getStorageKey(userId), JSON.stringify(payload));
  if (isApiEnabled()) {
    apiRequest('/api/preferences', {
      method: 'PUT',
      body: {
        minBudget: payload.budgetMin,
        maxBudget: payload.budgetMax,
        preferredLocation: payload.preferredLocation,
        sleepingTime: payload.sleepingTime,
        wakeUpTime: payload.wakeUpTime,
        foodHabits: payload.foodHabits,
        smokingPreference: payload.smokingPreference,
        drinkingPreference: payload.drinkingPreference,
        cleanliness: payload.cleanliness,
        noisePreference: payload.noisePreference,
        visitorsPreference: payload.visitors,
        petsPreference: payload.pets,
        acPreference: payload.acPreference,
        bathroomPreference: payload.bathroomPreference,
        workSchedule: payload.workSchedule,
        roomSharingPreference: payload.roomSharingPreference,
        dailyRoutine: payload.dailyRoutine,
        socialHabits: payload.socialHabits,
        additionalNotes: payload.additionalLifestyleRequirements,
      },
    }).catch(() => {});
  }
  return payload;
}

export async function fetchUserPreferencesFromApi(userId) {
  if (!isApiEnabled()) return getSavedUserPreferences(userId);
  try {
    const data = await apiRequest('/api/preferences');
    if (!data) return getSavedUserPreferences(userId);
    const mapped = {
      ...DEFAULT_USER_PREFERENCES,
      budgetMin: data.min_budget ?? '',
      budgetMax: data.max_budget ?? '',
      preferredLocation: data.preferred_location ?? '',
      sleepingTime: data.sleeping_time ?? '',
      wakeUpTime: data.wake_up_time ?? '',
      foodHabits: data.food_habits ?? '',
      smokingPreference: data.smoking_preference ?? '',
      drinkingPreference: data.drinking_preference ?? '',
      cleanliness: data.cleanliness ?? '',
      noisePreference: data.noise_preference ?? '',
      visitors: data.visitors_preference ?? '',
      pets: data.pets_preference ?? '',
      acPreference: data.ac_preference ?? '',
      bathroomPreference: data.bathroom_preference ?? '',
      workSchedule: data.work_schedule ?? '',
      roomSharingPreference: data.room_sharing_preference ?? '',
      dailyRoutine: data.daily_routine ?? '',
      socialHabits: data.social_habits ?? '',
      additionalLifestyleRequirements: data.additional_notes ?? '',
    };
    localStorage.setItem(getStorageKey(userId), JSON.stringify(mapped));
    return mapped;
  } catch {
    return getSavedUserPreferences(userId);
  }
}

export function getCompatibilityCategory(percentage) {
  if (percentage === null || percentage === undefined) return 'Insufficient Data';
  if (percentage >= 85) return 'Excellent Match';
  if (percentage >= 70) return 'Good Match';
  if (percentage >= 50) return 'Average Match';
  return 'Low Compatibility';
}

// A. Budget Compatibility (20%)
export function scoreBudgetCompatibility(userPrefs, candidate) {
  const uMin = Number(userPrefs?.budgetMin);
  const uMax = Number(userPrefs?.budgetMax);
  const cMin = Number(candidate?.budgetMin ?? candidate?.budget);
  const cMax = Number(candidate?.budgetMax ?? candidate?.budget);

  if ((!uMin && !uMax) || (!cMin && !cMax)) return null;

  const minA = uMin || 0;
  const maxA = uMax || minA;
  const minB = cMin || 0;
  const maxB = cMax || minB;

  if (minA === minB && maxA === maxB) return 100;

  const overlapStart = Math.max(minA, minB);
  const overlapEnd = Math.min(maxA, maxB);

  if (overlapEnd >= overlapStart) {
    const unionSpan = Math.max(maxA, maxB) - Math.min(minA, minB);
    if (unionSpan === 0) return 100;
    const overlapSpan = overlapEnd - overlapStart;
    // Significant overlap gives high score (75–100)
    const ratio = overlapSpan / unionSpan;
    return Math.round(75 + ratio * 25);
  }

  // No overlap
  return 0;
}

// B. Sleeping Time & Wake-up Time Compatibility (15%) — handles across midnight
function sleepLabelToHour(label) {
  switch (label) {
    case 'Before 10 PM':
      return 21.5;
    case '10 PM – 12 AM':
      return 23.0;
    case 'After 12 AM':
      return 25.5; // 1:30 AM expressed continuously past midnight
    default:
      return null;
  }
}

function wakeLabelToHour(label) {
  switch (label) {
    case 'Before 6 AM':
      return 5.5;
    case '6 AM – 8 AM':
      return 7.0;
    case 'After 8 AM':
      return 9.0;
    default:
      return null;
  }
}

export function scoreSleepingTimeCompatibility(userPrefs, candidatePrefs) {
  const uSleep = userPrefs?.sleepingTime;
  const cSleep = candidatePrefs?.sleepingTime;
  const uWake = userPrefs?.wakeUpTime;
  const cWake = candidatePrefs?.wakeUpTime;

  if (!uSleep || !cSleep) return null;

  if (uSleep === 'Flexible' || cSleep === 'Flexible') {
    return 90;
  }

  const sleepHourA = sleepLabelToHour(uSleep);
  const sleepHourB = sleepLabelToHour(cSleep);
  if (sleepHourA === null || sleepHourB === null) return null;

  // Circular 24h difference across midnight
  const rawSleepDiff = Math.abs(sleepHourA - sleepHourB);
  const sleepDiff = Math.min(rawSleepDiff, 24 - rawSleepDiff);

  let sleepScore = 100;
  if (sleepDiff === 0) sleepScore = 100;
  else if (sleepDiff <= 2) sleepScore = 80;
  else if (sleepDiff <= 3.5) sleepScore = 55;
  else sleepScore = 25;

  if (uWake && cWake && uWake !== 'Flexible' && cWake !== 'Flexible') {
    const wakeA = wakeLabelToHour(uWake);
    const wakeB = wakeLabelToHour(cWake);
    if (wakeA !== null && wakeB !== null) {
      const wakeDiff = Math.abs(wakeA - wakeB);
      let wakeScore = 100;
      if (wakeDiff === 0) wakeScore = 100;
      else if (wakeDiff <= 2) wakeScore = 80;
      else wakeScore = 35;
      return Math.round((sleepScore + wakeScore) / 2);
    }
  }

  return sleepScore;
}

// C. Cleanliness Preference (15%)
export function scoreCleanlinessCompatibility(userPrefs, candidatePrefs) {
  const uClean = userPrefs?.cleanliness;
  const cClean = candidatePrefs?.cleanliness;
  if (!uClean || !cClean) return null;

  if (uClean === cClean) return 100;
  if (
    (uClean === 'Very Clean' && cClean === 'Moderate') ||
    (uClean === 'Moderate' && cClean === 'Very Clean') ||
    (uClean === 'Moderate' && cClean === 'Flexible') ||
    (uClean === 'Flexible' && cClean === 'Moderate')
  ) {
    return 65;
  }
  return 25;
}

// D. Food Habits Compatibility (10%)
export function scoreFoodHabitsCompatibility(userPrefs, candidatePrefs) {
  const uFood = userPrefs?.foodHabits;
  const cFood = candidatePrefs?.foodHabits;
  if (!uFood || !cFood) return null;

  if (uFood === cFood) return 100;
  if (uFood === 'No Preference' || cFood === 'No Preference') return 90;

  const vegGroup = ['Vegetarian', 'Vegan', 'Eggetarian'];
  if (vegGroup.includes(uFood) && vegGroup.includes(cFood)) {
    return 70;
  }
  return 25;
}

// E. Smoking Preference (10%)
export function scoreSmokingCompatibility(userPrefs, candidatePrefs) {
  const uSmoke = userPrefs?.smokingPreference;
  const cSmoke = candidatePrefs?.smokingPreference;
  if (!uSmoke || !cSmoke) return null;

  if (uSmoke === cSmoke) return 100;
  if (uSmoke === 'No Preference' || cSmoke === 'No Preference') return 90;
  return 20;
}

// F. Work/Study Schedule Compatibility (10%)
export function scoreWorkScheduleCompatibility(userPrefs, candidatePrefs) {
  const uWork = userPrefs?.workSchedule;
  const cWork = candidatePrefs?.workSchedule;
  if (!uWork || !cWork) return null;

  if (uWork === cWork) return 100;
  if (uWork === 'Flexible' || cWork === 'Flexible') return 85;
  if (
    (uWork === 'Day Shift' && cWork === 'Student Schedule') ||
    (uWork === 'Student Schedule' && cWork === 'Day Shift')
  ) {
    return 75;
  }
  return 25;
}

// G. Noise Tolerance (10%)
export function scoreNoiseToleranceCompatibility(userPrefs, candidatePrefs) {
  const uNoise = userPrefs?.noisePreference;
  const cNoise = candidatePrefs?.noisePreference;
  if (!uNoise || !cNoise) return null;

  if (uNoise === cNoise) return 100;
  if (uNoise === 'No Preference' || cNoise === 'No Preference') return 90;
  return 50;
}

// H. Other Lifestyle Preferences (10%)
export function scoreOtherLifestyleCompatibility(userPrefs, candidatePrefs, candidate) {
  const subScores = [];

  const compareFlexible = (uVal, cVal) => {
    if (!uVal || !cVal) return;
    if (uVal === cVal) subScores.push(100);
    else if (
      uVal === 'No Preference' ||
      cVal === 'No Preference' ||
      uVal === 'Flexible' ||
      cVal === 'Flexible'
    ) {
      subScores.push(85);
    } else {
      subScores.push(35);
    }
  };

  compareFlexible(userPrefs?.visitors, candidatePrefs?.visitors);
  compareFlexible(userPrefs?.pets, candidatePrefs?.pets);
  compareFlexible(userPrefs?.drinkingPreference, candidatePrefs?.drinkingPreference);
  compareFlexible(userPrefs?.roomSharingPreference, candidatePrefs?.roomSharingPreference);
  compareFlexible(userPrefs?.bathroomPreference, candidatePrefs?.bathroomPreference);
  compareFlexible(userPrefs?.acPreference, candidatePrefs?.acPreference);

  if (userPrefs?.preferredLocation?.trim() && candidate?.preferredLocation) {
    const q = userPrefs.preferredLocation.trim().toLowerCase();
    const loc = candidate.preferredLocation.toLowerCase();
    const city = (candidate.city || '').toLowerCase();
    subScores.push(loc.includes(q) || city.includes(q) || q.includes(city) ? 100 : 30);
  }

  if (subScores.length === 0) return null;
  const total = subScores.reduce((acc, s) => acc + s, 0);
  return Math.round(total / subScores.length);
}

// Separate Mandatory Compatibility & Eligibility Validation
export function validateCandidateEligibility(userPrefs, candidate, currentUserId = null) {
  if (!candidate) {
    return { eligible: false, reason: 'Candidate profile unavailable.' };
  }
  if (currentUserId && candidate.id === currentUserId) {
    return { eligible: false, reason: 'Cannot match with yourself.' };
  }
  if (!isEligibleAge(candidate.age)) {
    return { eligible: false, reason: 'Candidate age must be between 18 and 40 years.' };
  }
  if (candidate.verifiedStatus !== 'Profile Verified') {
    return { eligible: false, reason: 'Candidate verification is not completed.' };
  }
  if (candidate.isActive === false || candidate.availableForMatching === false) {
    return { eligible: false, reason: 'Candidate is inactive or unavailable for matching.' };
  }

  const cPrefs = candidate.preferences || {};

  if (userPrefs?.mandatoryNoSmoking && cPrefs.smokingPreference === 'Smoker') {
    return {
      eligible: false,
      reason: 'Mandatory conflict: Smoking is not acceptable.',
    };
  }

  if (userPrefs?.mandatoryBudget && userPrefs?.budgetMax) {
    const cMin = Number(candidate.budgetMin ?? candidate.budget);
    if (cMin > Number(userPrefs.budgetMax)) {
      return {
        eligible: false,
        reason: 'Mandatory conflict: Candidate budget exceeds your maximum limit.',
      };
    }
  }

  if (userPrefs?.mandatoryFood && userPrefs?.foodHabits) {
    const vegOnly = ['Vegetarian', 'Vegan'];
    if (vegOnly.includes(userPrefs.foodHabits) && cPrefs.foodHabits === 'Non-Vegetarian') {
      return {
        eligible: false,
        reason: 'Mandatory conflict: Food habit requirement does not match.',
      };
    }
  }

  return { eligible: true, reason: '' };
}

/**
 * Full Weighted Compatibility Calculation Engine
 * Final Score = Sum(Individual Score * Weight) / Sum(Applicable Weights)
 */
export function calculateCompatibilityReport(userPrefs, candidate, currentUserId = null) {
  const eligibility = validateCandidateEligibility(userPrefs, candidate, currentUserId);
  if (!eligibility.eligible) {
    return {
      eligible: false,
      rejectionReason: eligibility.reason,
      score: null,
      category: 'Rejected',
      comparedCount: 0,
      totalCategories: 8,
      insufficientData: false,
      breakdown: [],
    };
  }

  const cPrefs = candidate.preferences || {};

  const evaluators = [
    {
      key: 'budget',
      label: 'Budget Compatibility',
      weight: COMPATIBILITY_WEIGHTS.budget,
      score: scoreBudgetCompatibility(userPrefs, candidate),
    },
    {
      key: 'sleepingTime',
      label: 'Sleeping Time Compatibility',
      weight: COMPATIBILITY_WEIGHTS.sleepingTime,
      score: scoreSleepingTimeCompatibility(userPrefs, cPrefs),
    },
    {
      key: 'cleanliness',
      label: 'Cleanliness Preference',
      weight: COMPATIBILITY_WEIGHTS.cleanliness,
      score: scoreCleanlinessCompatibility(userPrefs, cPrefs),
    },
    {
      key: 'foodHabits',
      label: 'Food Habits Compatibility',
      weight: COMPATIBILITY_WEIGHTS.foodHabits,
      score: scoreFoodHabitsCompatibility(userPrefs, cPrefs),
    },
    {
      key: 'smokingPreference',
      label: 'Smoking Preference',
      weight: COMPATIBILITY_WEIGHTS.smokingPreference,
      score: scoreSmokingCompatibility(userPrefs, cPrefs),
    },
    {
      key: 'workSchedule',
      label: 'Work/Study Schedule',
      weight: COMPATIBILITY_WEIGHTS.workSchedule,
      score: scoreWorkScheduleCompatibility(userPrefs, cPrefs),
    },
    {
      key: 'noisePreference',
      label: 'Noise Tolerance',
      weight: COMPATIBILITY_WEIGHTS.noisePreference,
      score: scoreNoiseToleranceCompatibility(userPrefs, cPrefs),
    },
    {
      key: 'otherLifestyle',
      label: 'Other Lifestyle Preferences',
      weight: COMPATIBILITY_WEIGHTS.otherLifestyle,
      score: scoreOtherLifestyleCompatibility(userPrefs, cPrefs, candidate),
    },
  ];

  const applicable = evaluators.filter((item) => item.score !== null);

  if (applicable.length === 0) {
    return {
      eligible: true,
      rejectionReason: '',
      score: null,
      category: 'Insufficient Data',
      comparedCount: 0,
      totalCategories: evaluators.length,
      insufficientData: true,
      breakdown: evaluators,
    };
  }

  const weightedSum = applicable.reduce((acc, item) => acc + item.score * item.weight, 0);
  const applicableWeightSum = applicable.reduce((acc, item) => acc + item.weight, 0);
  const finalPercentage = Math.round(weightedSum / applicableWeightSum);

  return {
    eligible: true,
    rejectionReason: '',
    score: finalPercentage,
    category: getCompatibilityCategory(finalPercentage),
    comparedCount: applicable.length,
    totalCategories: evaluators.length,
    insufficientData: applicable.length < 3,
    breakdown: evaluators,
  };
}

// Backward-compatible helper returning numeric percentage
export function calculateRoommateCompatibility(userPrefs, candidate) {
  const report = calculateCompatibilityReport(userPrefs, candidate);
  return report.score ?? 0;
}

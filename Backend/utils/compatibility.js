/**
 * Rule-based Weighted Roommate Compatibility Algorithm (No AI/ML)
 * Total weight = 100%:
 * - Budget: 20%
 * - Sleeping & Wake-up Time: 15%
 * - Cleanliness: 15%
 * - Food Habits: 10%
 * - Smoking: 10%
 * - Work/Study Schedule: 10%
 * - Noise Tolerance: 10%
 * - Other Lifestyle (Drinking, Visitors, Pets, AC, Bathroom, Room Sharing): 10%
 */

function toMinutes(timeStr, fallback = 1380) {
  if (!timeStr || !timeStr.includes(':')) return fallback;
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  return h * 60 + m;
}

function circularMinuteDiff(m1, m2) {
  const diff = Math.abs(m1 - m2);
  return Math.min(diff, 1440 - diff);
}

function scoreBudget(a, b) {
  const minA = Number(a.min_budget ?? a.minBudget ?? 5000);
  const maxA = Number(a.max_budget ?? a.maxBudget ?? 15000);
  const minB = Number(b.min_budget ?? b.minBudget ?? 5000);
  const maxB = Number(b.max_budget ?? b.maxBudget ?? 15000);

  const overlapMin = Math.max(minA, minB);
  const overlapMax = Math.min(maxA, maxB);
  if (overlapMax < overlapMin) return 0;

  const overlapSpan = overlapMax - overlapMin;
  const unionSpan = Math.max(1, Math.max(maxA, maxB) - Math.min(minA, minB));
  return Math.round((overlapSpan / unionSpan) * 100);
}

function scoreSleep(a, b) {
  const sleepDiff = circularMinuteDiff(
    toMinutes(a.sleeping_time ?? a.sleepingTime, 1380),
    toMinutes(b.sleeping_time ?? b.sleepingTime, 1380)
  );
  const wakeDiff = circularMinuteDiff(
    toMinutes(a.wake_up_time ?? a.wakeUpTime, 420),
    toMinutes(b.wake_up_time ?? b.wakeUpTime, 420)
  );
  const avgDiff = (sleepDiff + wakeDiff) / 2;
  if (avgDiff <= 30) return 100;
  if (avgDiff <= 60) return 85;
  if (avgDiff <= 120) return 65;
  if (avgDiff <= 180) return 40;
  return 15;
}

function scoreExactOrFlexible(valA, valB, flexibleValue = 'No Preference') {
  const a = valA || flexibleValue;
  const b = valB || flexibleValue;
  if (a === flexibleValue || b === flexibleValue) return 90;
  return a === b ? 100 : 25;
}

function scoreSmoking(valA, valB) {
  const a = valA || 'No Preference';
  const b = valB || 'No Preference';
  if (a === 'No Preference' || b === 'No Preference') return 85;
  if (a === b) return 100;
  return 0; // Hard conflict between Smoker and Non-Smoker
}

export function calculateCompatibilityReport(prefA = {}, prefB = {}) {
  const budget = scoreBudget(prefA, prefB);
  const sleep = scoreSleep(prefA, prefB);
  const cleanliness = scoreExactOrFlexible(prefA.cleanliness, prefB.cleanliness, 'Flexible');
  const food = scoreExactOrFlexible(
    prefA.food_habits ?? prefA.foodHabits,
    prefB.food_habits ?? prefB.foodHabits
  );
  const smoking = scoreSmoking(
    prefA.smoking_preference ?? prefA.smokingPreference,
    prefB.smoking_preference ?? prefB.smokingPreference
  );
  const workSchedule = scoreExactOrFlexible(
    prefA.work_schedule ?? prefA.workSchedule,
    prefB.work_schedule ?? prefB.workSchedule,
    'Flexible'
  );
  const noise = scoreExactOrFlexible(
    prefA.noise_preference ?? prefA.noisePreference,
    prefB.noise_preference ?? prefB.noisePreference
  );

  const otherScores = [
    scoreExactOrFlexible(
      prefA.drinking_preference ?? prefA.drinkingPreference,
      prefB.drinking_preference ?? prefB.drinkingPreference
    ),
    scoreExactOrFlexible(
      prefA.visitors_preference ?? prefA.visitorsPreference,
      prefB.visitors_preference ?? prefB.visitorsPreference
    ),
    scoreExactOrFlexible(
      prefA.pets_preference ?? prefA.petsPreference,
      prefB.pets_preference ?? prefB.petsPreference
    ),
    scoreExactOrFlexible(
      prefA.ac_preference ?? prefA.acPreference,
      prefB.ac_preference ?? prefB.acPreference
    ),
    scoreExactOrFlexible(
      prefA.bathroom_preference ?? prefA.bathroomPreference,
      prefB.bathroom_preference ?? prefB.bathroomPreference
    ),
    scoreExactOrFlexible(
      prefA.room_sharing_preference ?? prefA.roomSharingPreference,
      prefB.room_sharing_preference ?? prefB.roomSharingPreference,
      ''
    ),
  ];
  const other = Math.round(otherScores.reduce((sum, s) => sum + s, 0) / otherScores.length);

  const totalScore = Math.round(
    budget * 0.2 +
      sleep * 0.15 +
      cleanliness * 0.15 +
      food * 0.1 +
      smoking * 0.1 +
      workSchedule * 0.1 +
      noise * 0.1 +
      other * 0.1
  );

  let category = 'Low Compatibility';
  if (totalScore >= 85) category = 'Excellent Match';
  else if (totalScore >= 70) category = 'Good Match';
  else if (totalScore >= 50) category = 'Average Match';

  return {
    compatibilityPercentage: totalScore,
    category,
    eligibleForRequest: totalScore >= 50 && budget > 0,
    breakdown: {
      budget,
      sleep,
      cleanliness,
      food,
      smoking,
      workSchedule,
      noise,
      other,
    },
  };
}

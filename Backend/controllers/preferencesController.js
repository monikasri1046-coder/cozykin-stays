import { query } from '../config/database.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function getMyPreferences(req, res) {
  const rows = await query('SELECT * FROM user_preferences WHERE user_id = ? LIMIT 1', [req.user.id]);
  return sendSuccess(res, 200, 'Preferences retrieved.', rows[0] || null);
}

export async function upsertMyPreferences(req, res) {
  const p = req.body;
  await query(
    `INSERT INTO user_preferences (
       user_id, min_budget, max_budget, preferred_location, sleeping_time, wake_up_time,
       food_habits, smoking_preference, drinking_preference, cleanliness, noise_preference,
       visitors_preference, pets_preference, ac_preference, bathroom_preference,
       work_schedule, room_sharing_preference, daily_routine, social_habits, additional_notes
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       min_budget = VALUES(min_budget),
       max_budget = VALUES(max_budget),
       preferred_location = VALUES(preferred_location),
       sleeping_time = VALUES(sleeping_time),
       wake_up_time = VALUES(wake_up_time),
       food_habits = VALUES(food_habits),
       smoking_preference = VALUES(smoking_preference),
       drinking_preference = VALUES(drinking_preference),
       cleanliness = VALUES(cleanliness),
       noise_preference = VALUES(noise_preference),
       visitors_preference = VALUES(visitors_preference),
       pets_preference = VALUES(pets_preference),
       ac_preference = VALUES(ac_preference),
       bathroom_preference = VALUES(bathroom_preference),
       work_schedule = VALUES(work_schedule),
       room_sharing_preference = VALUES(room_sharing_preference),
       daily_routine = VALUES(daily_routine),
       social_habits = VALUES(social_habits),
       additional_notes = VALUES(additional_notes)`,
    [
      req.user.id,
      Number(p.minBudget ?? 5000),
      Number(p.maxBudget ?? 15000),
      p.preferredLocation || null,
      p.sleepingTime || '23:00',
      p.wakeUpTime || '07:00',
      p.foodHabits || 'No Preference',
      p.smokingPreference || 'Non-Smoker',
      p.drinkingPreference || 'No Preference',
      p.cleanliness || 'Moderate',
      p.noisePreference || 'Quiet Environment',
      p.visitorsPreference || 'Occasionally',
      p.petsPreference || 'No Preference',
      p.acPreference || 'No Preference',
      p.bathroomPreference || 'No Preference',
      p.workSchedule || 'Student Schedule',
      p.roomSharingPreference || '2-Sharing',
      p.dailyRoutine || 'Flexible',
      p.socialHabits || 'Balanced',
      p.additionalNotes || null,
    ]
  );

  const saved = await query('SELECT * FROM user_preferences WHERE user_id = ? LIMIT 1', [req.user.id]);
  return sendSuccess(res, 200, 'Roommate preferences saved successfully.', saved[0]);
}

import { query } from '../config/database.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function getMyPreferences(req, res) {
  const rows = await query(
    'SELECT * FROM user_preferences WHERE user_id = :1 FETCH FIRST 1 ROWS ONLY',
    [req.user.id]
  );
  return sendSuccess(res, 200, 'Preferences retrieved.', rows[0] || null);
}

export async function upsertMyPreferences(req, res) {
  const p = req.body;
  const params = [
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
  ];

  await query(
    `MERGE INTO user_preferences up
     USING (SELECT :1 AS user_id FROM DUAL) src
     ON (up.user_id = src.user_id)
     WHEN MATCHED THEN
       UPDATE SET
         min_budget = :2, max_budget = :3, preferred_location = :4,
         sleeping_time = :5, wake_up_time = :6, food_habits = :7,
         smoking_preference = :8, drinking_preference = :9, cleanliness = :10,
         noise_preference = :11, visitors_preference = :12, pets_preference = :13,
         ac_preference = :14, bathroom_preference = :15, work_schedule = :16,
         room_sharing_preference = :17, daily_routine = :18, social_habits = :19,
         additional_notes = :20
     WHEN NOT MATCHED THEN
       INSERT (
         user_id, min_budget, max_budget, preferred_location, sleeping_time, wake_up_time,
         food_habits, smoking_preference, drinking_preference, cleanliness, noise_preference,
         visitors_preference, pets_preference, ac_preference, bathroom_preference,
         work_schedule, room_sharing_preference, daily_routine, social_habits, additional_notes
       ) VALUES (
         :21, :22, :23, :24, :25, :26, :27, :28, :29, :30, :31, :32, :33, :34, :35, :36, :37, :38, :39, :40
       )`,
    [...params, ...params]
  );

  const saved = await query(
    'SELECT * FROM user_preferences WHERE user_id = :1 FETCH FIRST 1 ROWS ONLY',
    [req.user.id]
  );
  return sendSuccess(res, 200, 'Roommate preferences saved successfully.', saved[0]);
}

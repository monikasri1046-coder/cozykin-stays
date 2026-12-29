import { createInterface } from 'node:readline/promises';
import { requestCallApproval } from '../services/twilio.js';
import { parseStudents } from './addDemoStudents.js';

// Trial Twilio accounts only text approved numbers. Each owner must answer a call and key in a code.
const { TWILIO_ACCOUNT_SID: account, TWILIO_API_KEY: key, TWILIO_API_SECRET: secret } = process.env;

async function approvedNumbers() {
  const response = await fetch(
    'https://api.twilio.com/2010-04-01/Accounts/' + account + '/OutgoingCallerIds.json?PageSize=50',
    {
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64') },
    }
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    if (body?.code === 8021)
      throw Error('This Twilio key may not manage phone numbers: ' + body.message);
    throw Error('Twilio refused the request, code ' + (body?.code || response.status) + '.');
  }
  return new Set((await response.json()).outgoing_caller_ids.map((item) => item.phone_number));
}

const prompt = createInterface({ input: process.stdin, output: process.stdout });
try {
  const students = parseStudents(process.env.DEMO_STUDENTS);
  let approved = await approvedNumbers();
  console.log('Approved numbers in Twilio: ' + approved.size);
  for (const { name, mobile } of students) {
    const number = '+91' + mobile;
    if (approved.has(number)) {
      console.log(name + ' ' + number + ': already approved');
      continue;
    }
    const answer = await prompt.question(
      '\n' +
        name +
        ' ' +
        number +
        ': is this phone ready to answer? Type y to call, Enter to skip: '
    );
    if (answer.trim().toLowerCase() !== 'y') continue;
    try {
      const code = await requestCallApproval(number);
      console.log('Twilio is calling now. On the phone keypad, type: ' + code);
    } catch (error) {
      console.log('Twilio could not call. Error code: ' + (error.providerCode || error.message));
      continue;
    }
    await prompt.question('Press Enter here after the call ends: ');
    approved = await approvedNumbers();
    console.log(approved.has(number) ? 'Approved.' : 'Not approved yet. Run this again to retry.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  prompt.close();
}

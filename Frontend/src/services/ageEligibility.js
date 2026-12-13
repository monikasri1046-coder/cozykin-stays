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

export function isEligibleAge(age) {
  return Number.isInteger(age) && age >= 18 && age <= 40;
}

/**
 * Validation utilities for OEPS
 */

/**
 * Validates password complexity:
 * - Minimum 8 characters
 * - At least one uppercase letter ([A-Z])
 * - At least one lowercase letter ([a-z])
 * - At least one digit ([0-9])
 * - At least one special character ([!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`])
 */
function validatePassword(password) {
  if (typeof password !== 'string') {
    return {
      isValid: false,
      message: 'Password must be a string.'
    };
  }

  if (password.length < 8) {
    return {
      isValid: false,
      message: 'Password must be at least 8 characters long.'
    };
  }

  if (!/[A-Z]/.test(password)) {
    return {
      isValid: false,
      message: 'Password must contain at least one uppercase letter.'
    };
  }

  if (!/[a-z]/.test(password)) {
    return {
      isValid: false,
      message: 'Password must contain at least one lowercase letter.'
    };
  }

  if (!/\d/.test(password)) {
    return {
      isValid: false,
      message: 'Password must contain at least one number.'
    };
  }

  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password)) {
    return {
      isValid: false,
      message: 'Password must contain at least one special character.'
    };
  }

  return { isValid: true, message: null };
}

/**
 * Validates email format
 */
function validateEmail(email) {
  if (typeof email !== 'string') {
    return false;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email.trim());
}

/**
 * Validates name length and type
 */
function validateName(name) {
  if (typeof name !== 'string') {
    return false;
  }
  const trimmed = name.trim();
  return trimmed.length >= 2 && trimmed.length <= 100;
}

module.exports = {
  validatePassword,
  validateEmail,
  validateName
};

export interface SignInValidationInput {
  email: string;
  password: string;
}

export interface SignUpValidationInput {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateEmailAddress(email: string): string | null {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    return 'Please enter your email address.';
  }
  if (normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validateSignInForm(input: SignInValidationInput): string | null {
  const emailErr = validateEmailAddress(input.email);
  if (emailErr) return emailErr;
  if (!input.password) {
    return 'Please enter your password.';
  }
  return null;
}

export function validateSignUpForm(input: SignUpValidationInput): string | null {
  const trimmedName = input.displayName.trim();
  if (trimmedName.length < 2) {
    return 'Please enter your full name (at least 2 characters).';
  }
  if (trimmedName.length > 120) {
    return 'Name must be 120 characters or fewer.';
  }
  const emailErr = validateEmailAddress(input.email);
  if (emailErr) return emailErr;
  if (input.password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Za-z]/.test(input.password) || !/[0-9]/.test(input.password)) {
    return 'Password must include at least one letter and one number.';
  }
  if (input.password !== input.confirmPassword) {
    return 'Passwords do not match.';
  }
  return null;
}

export function mapFirebaseAuthError(error: unknown, context: 'signin' | 'signup' | 'reset' | 'google' | 'verify'): string | null {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code)
      : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return null;
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email & Password sign-in is not saved yet in Firebase Console. Click Save on the Email/Password provider screen and try again.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts right now. Please wait a moment and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to authentication service. Check your connection and try again.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }

  if (context === 'signin') {
    // Use a unified neutral message for wrong password / missing account to prevent account enumeration
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'Invalid email or password. Please check your credentials and try again.';
    }
    if (code === 'auth/user-disabled') {
      return 'This account has been disabled. Please contact support.';
    }
    return 'Unable to sign in right now. Please try again.';
  }

  if (context === 'signup') {
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Please choose a stronger password (at least 8 characters with letters and numbers).';
    }
    return 'Unable to create your account right now. Please try again.';
  }

  if (context === 'reset') {
    // Return neutral guidance on user-not-found to avoid revealing registered addresses
    if (code === 'auth/user-not-found') {
      return null;
    }
    return 'Unable to send a password reset email right now. Please try again.';
  }

  if (context === 'verify') {
    return 'Could not send the verification email right now. Please wait a moment and try again.';
  }

  return 'Unable to complete Google sign-in right now. Please try again.';
}

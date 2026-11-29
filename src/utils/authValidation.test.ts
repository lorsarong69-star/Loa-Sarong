import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapFirebaseAuthError,
  normalizeEmail,
  validateEmailAddress,
  validateSignInForm,
  validateSignUpForm,
} from './authValidation';

test('normalizeEmail trims and lowercases email addresses', () => {
  assert.equal(normalizeEmail('  User@Example.COM  '), 'user@example.com');
});

test('validateEmailAddress rejects empty and malformed addresses', () => {
  assert.ok(validateEmailAddress(''));
  assert.ok(validateEmailAddress('invalid-email'));
  assert.ok(validateEmailAddress('a@b'));
  assert.equal(validateEmailAddress('sokha@samleng.studio'), null);
});

test('validateSignInForm checks email and non-empty password', () => {
  assert.ok(validateSignInForm({ email: '', password: 'secret' }));
  assert.ok(validateSignInForm({ email: 'user@example.com', password: '' }));
  assert.equal(validateSignInForm({ email: 'user@example.com', password: 'Password1' }), null);
});

test('validateSignUpForm enforces name, email, strong password, and confirmation match', () => {
  assert.ok(
    validateSignUpForm({
      displayName: 'A',
      email: 'user@example.com',
      password: 'Password1',
      confirmPassword: 'Password1',
    }),
  );

  assert.ok(
    validateSignUpForm({
      displayName: 'Sokha Chan',
      email: 'user@example.com',
      password: 'short1',
      confirmPassword: 'short1',
    }),
  );

  assert.ok(
    validateSignUpForm({
      displayName: 'Sokha Chan',
      email: 'user@example.com',
      password: 'onlyletters',
      confirmPassword: 'onlyletters',
    }),
  );

  assert.ok(
    validateSignUpForm({
      displayName: 'Sokha Chan',
      email: 'user@example.com',
      password: 'Password1',
      confirmPassword: 'Password2',
    }),
  );

  assert.equal(
    validateSignUpForm({
      displayName: 'Sokha Chan',
      email: 'sokha@example.com',
      password: 'Password1',
      confirmPassword: 'Password1',
    }),
    null,
  );
});

test('mapFirebaseAuthError returns unified neutral error on invalid credentials and handles provider not enabled', () => {
  const wrongPw = mapFirebaseAuthError({ code: 'auth/wrong-password' }, 'signin');
  const notFound = mapFirebaseAuthError({ code: 'auth/user-not-found' }, 'signin');
  const invalidCred = mapFirebaseAuthError({ code: 'auth/invalid-credential' }, 'signin');
  assert.equal(wrongPw, notFound);
  assert.equal(wrongPw, invalidCred);

  const notAllowed = mapFirebaseAuthError({ code: 'auth/operation-not-allowed' }, 'signup');
  assert.ok(notAllowed && notAllowed.includes('Firebase Console'));

  assert.equal(mapFirebaseAuthError({ code: 'auth/popup-closed-by-user' }, 'google'), null);
  assert.equal(mapFirebaseAuthError({ code: 'auth/user-not-found' }, 'reset'), null);
});

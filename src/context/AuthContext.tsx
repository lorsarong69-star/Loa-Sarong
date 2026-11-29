import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { mapFirebaseAuthError, normalizeEmail } from '../utils/authValidation';

interface AuthContextValue {
  user: User | null;
  emailVerified: boolean;
  loading: boolean;
  signingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (displayName: string, email: string, password: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshUserSession: () => Promise<boolean>;
  signOut: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Keep latest Firebase ID token in memory only (never localStorage)
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      if (nextUser) {
        try {
          tokenRef.current = await nextUser.getIdToken();
        } catch {
          tokenRef.current = null;
        }
      } else {
        tokenRef.current = null;
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      tokenRef.current = null;
      return null;
    }
    const freshToken = await currentUser.getIdToken(forceRefresh);
    tokenRef.current = freshToken;
    return freshToken;
  }, []);

  // Standard Google Sign-In (basic profile & email only)
  const signInWithGoogle = useCallback(async (): Promise<void> => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      if (result.user) {
        tokenRef.current = await result.user.getIdToken();
        setEmailVerified(Boolean(result.user.emailVerified));
      }
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err, 'google'));
    } finally {
      setSigningIn(false);
    }
  }, [signingIn]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      if (signingIn) return false;
      setSigningIn(true);
      setAuthError(null);
      try {
        const result = await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
        if (result.user) {
          tokenRef.current = await result.user.getIdToken(true);
          setUser(auth.currentUser);
          setEmailVerified(Boolean(auth.currentUser?.emailVerified));
        }
        return true;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err, 'signin'));
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [signingIn],
  );

  const signUpWithEmail = useCallback(
    async (displayName: string, email: string, password: string): Promise<boolean> => {
      if (signingIn) return false;
      setSigningIn(true);
      setAuthError(null);
      try {
        const credential = await createUserWithEmailAndPassword(
          auth,
          normalizeEmail(email),
          password,
        );
        const trimmedName = displayName.trim().slice(0, 120);
        if (trimmedName) {
          await updateProfile(credential.user, { displayName: trimmedName });
        }
        try {
          await sendEmailVerification(credential.user);
        } catch {
          // User can resend verification from the verification gate screen
        }
        await reload(credential.user);
        tokenRef.current = await credential.user.getIdToken(true);
        setUser(auth.currentUser);
        setEmailVerified(Boolean(auth.currentUser?.emailVerified));
        return true;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err, 'signup'));
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [signingIn],
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, normalizeEmail(email));
      return true;
    } catch (err) {
      const mapped = mapFirebaseAuthError(err, 'reset');
      if (mapped === null) {
        // Neutral success response when user-not-found to prevent email enumeration
        return true;
      }
      setAuthError(mapped);
      return false;
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    const currentUser = auth.currentUser;
    if (!currentUser) return false;
    setAuthError(null);
    try {
      await sendEmailVerification(currentUser);
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err, 'verify'));
      return false;
    }
  }, []);

  const refreshUserSession = useCallback(async (): Promise<boolean> => {
    const currentUser = auth.currentUser;
    if (!currentUser) return false;
    setAuthError(null);
    try {
      await reload(currentUser);
      tokenRef.current = await currentUser.getIdToken(true);
      const verified = Boolean(auth.currentUser?.emailVerified);
      setUser(auth.currentUser);
      setEmailVerified(verified);
      return verified;
    } catch {
      return false;
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    tokenRef.current = null;
    setEmailVerified(false);
    await firebaseSignOut(auth);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      emailVerified,
      loading,
      signingIn,
      authError,
      clearAuthError,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshUserSession,
      signOut,
      getIdToken,
    }),
    [
      user,
      emailVerified,
      loading,
      signingIn,
      authError,
      clearAuthError,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshUserSession,
      signOut,
      getIdToken,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}

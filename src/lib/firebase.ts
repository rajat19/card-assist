import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';

/**
 * The app is served entirely from bundled JSON — Firebase is used only for
 * Firebase AI Logic (Gemini) in src/services/ai.ts. Firestore and Cloud
 * Functions clients are deliberately not initialised here; they were dead
 * weight in the bundle.
 *
 * These values are public by design (they identify the project, they don't
 * authorise anything). Abuse of the AI endpoint is prevented by Firebase App
 * Check — see README.
 */
const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? 'AIzaSyADjIm9FJPn1pdf3RV-teKKjHcHKGqynjU',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? 'credit-check-paradox.firebaseapp.com',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? 'credit-check-paradox',
    storageBucket:
        import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? 'credit-check-paradox.firebasestorage.app',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '693435546549',
    appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '1:693435546549:web:bbd82aab1caba65d1437fc',
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? 'G-5RK4XD4WSW',
};

let app: FirebaseApp | undefined;

export function getFirebaseApp(): FirebaseApp {
    if (!app) {
        app = getApps().length ? getApps()[0]! : initializeApp(firebaseConfig);
    }
    return app;
}

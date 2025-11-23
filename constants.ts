import { Mood } from './types';

// NOTE: In a production environment, strictly use process.env.
// We are using the keys provided by the user for this specific generation.
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCjNteLQL7xYaCe8eJOv9x29Bkh8ghWY8g",
  authDomain: "sift-247.firebaseapp.com",
  projectId: "sift-247",
  storageBucket: "sift-247.firebasestorage.app",
  messagingSenderId: "899178352574",
  appId: "1:899178352574:web:7a00bd6c1d5fb48d0233ef",
  measurementId: "G-SB68HZGZBN"
};

export const GEMINI_API_KEY = "AIzaSyAiGd0U-FaUcczbtw0q-PzK6_DYiifwShM";

export const EMOTION_IMAGES: Record<Mood, string> = {
  [Mood.Happy]: "https://picsum.photos/id/1081/400/400", // Yellowish/Sunny tone
  [Mood.Sad]: "https://picsum.photos/id/1048/400/400", // Blue/Muted tone
  [Mood.Angry]: "https://picsum.photos/id/1056/400/400", // Red/Intense tone
  [Mood.Neutral]: "https://picsum.photos/id/106/400/400", // Calm/Grey tone
};

export const GENAI_MODEL = 'gemini-2.5-flash';
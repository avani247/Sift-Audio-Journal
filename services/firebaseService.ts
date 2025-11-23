import { initializeApp } from 'firebase/app';
import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  orderBy,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  setLogLevel
} from 'firebase/firestore';
import { FIREBASE_CONFIG } from '../constants';
import { Goal, JournalEntry } from '../types';

// Initialize Firebase
const app = initializeApp(FIREBASE_CONFIG);

// Suppress known offline connectivity warnings
setLogLevel('error');

// Initialize Firestore with persistent local cache (Offline support)
// experimentalForceLongPolling helps in environments with restricted WebSocket access
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
  experimentalForceLongPolling: true, 
});

// --- Goals Operations ---

export const subscribeToGoals = (callback: (goals: Goal[]) => void) => {
  const q = query(collection(db, 'goals'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const goals = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as Goal[];
    callback(goals);
  }, (error) => {
    // Suppress noisy offline errors
    if (error.code !== 'unavailable') {
      console.warn("Goals sync error:", error);
    }
  });
};

export const addGoal = async (title: string, keywordsString: string) => {
  const newGoalRef = doc(collection(db, 'goals'));
  const keywords = keywordsString.split(',').map(k => k.trim()).filter(k => k.length > 0);
  
  const goal: Goal = {
    id: newGoalRef.id,
    title,
    keywords,
    createdAt: Date.now()
  };
  
  await setDoc(newGoalRef, goal);
};

export const deleteGoal = async (goalId: string) => {
  await deleteDoc(doc(db, 'goals', goalId));
};

export const updateGoal = async (goalId: string, title: string, keywordsString: string) => {
   const keywords = keywordsString.split(',').map(k => k.trim()).filter(k => k.length > 0);
   await setDoc(doc(db, 'goals', goalId), {
     title,
     keywords
   }, { merge: true });
};

// --- Entries Operations ---

export const subscribeToEntries = (callback: (entries: JournalEntry[]) => void) => {
  // Order by ID (YYYY-MM-DD) descending to see newest first
  const q = query(collection(db, 'entries')); 
  return onSnapshot(q, (snapshot) => {
    const entries = snapshot.docs.map(doc => ({
        ...doc.data()
    })) as JournalEntry[];
    // Manual sort since ID is date string YYYY-MM-DD
    entries.sort((a, b) => b.id.localeCompare(a.id));
    callback(entries);
  }, (error) => {
    // Suppress noisy offline errors
    if (error.code !== 'unavailable') {
      console.warn("Entries sync error:", error);
    }
  });
};

export const saveEntry = async (entry: JournalEntry) => {
  // setDoc works offline (writes to local cache, syncs later)
  try {
    await setDoc(doc(db, 'entries', entry.id), entry);
  } catch (error) {
    console.error("Error saving entry:", error);
  }
};
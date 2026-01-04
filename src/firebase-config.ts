
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDrs78mNZnZ1CB8Az0u2LC9EkrEmMpeNWQ",
  authDomain: "tt-scheduler-21690.firebaseapp.com",
  projectId: "tt-scheduler-21690",
  storageBucket: "tt-scheduler-21690.firebasestorage.app",
  messagingSenderId: "359392419386",
  appId: "1:359392419386:web:37d8b2a92a319ecc8d5f03",
  measurementId: "G-VW89LJK99K"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

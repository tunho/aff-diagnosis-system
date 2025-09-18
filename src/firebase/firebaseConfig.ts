// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAc6WhOgygE0pCUvZKHZaFG_lmNUSsR8UQ",
  authDomain: "diagnosis-system-abb30.firebaseapp.com",
  projectId: "diagnosis-system-abb30",
  storageBucket: "diagnosis-system-abb30.firebasestorage.app",
  messagingSenderId: "932912275709",
  appId: "1:932912275709:web:5c3429ad00fc4484825e94",
  measurementId: "G-5PXYY442XF"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
export default firebaseConfig
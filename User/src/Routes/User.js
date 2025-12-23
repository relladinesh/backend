import express from 'express';
import { 
  loginUser, 
  myProfile, 
  verifyOtp,
  getAllUsers, 
  getAuser,
  updateProfile,
  updateLastSeen,
  getUserLastSeen,
  getUsersByIds
} from '../Controller/User.js';
import isAuth from '../middleware/isAuth.js';

const router = express. Router();

// ========== AUTH ROUTES ==========
router.post("/login", loginUser);
router.post("/verify-otp", verifyOtp);

// ========== USER PROFILE ROUTES (Protected) ==========
router.get("/me", isAuth, myProfile);
router.put("/update-profile", isAuth, updateProfile);

// ========== USER LIST ROUTES ==========
router.get("/user/all", isAuth, getAllUsers);

// ========== PUBLIC USER ROUTES (No Auth - For Chat Service) ==========
// ✅ Remove isAuth from these routes so Chat Service can access them
router.get("/user/:id", getAuser); // Chat service needs this
router.get("/user/:userId/status", getUserLastSeen); // Chat service needs this
router.post("/users/bulk", getUsersByIds); // Chat service needs this
router.put("/user/:userId/last-seen", updateLastSeen); // Socket updates need this

export default router;
import TryCatch from "../config/TryCatch.js";
import { redisClient } from "../index.js";
import { publishToQueue } from "../config/rabbitmq.js";
import User from "../Model/User.js";
import { generateToken } from "../config/generatetoken.js";

// ========== LOGIN & SEND OTP ==========
export const loginUser = TryCatch(async (req, res) => {
  const { email } = req.body;

  // Rate limiting key
  const rateLimitKey = `login_attempts:${email}`;
  const rateLimit = await redisClient.get(rateLimitKey);

  if (rateLimit) {
    return res
      .status(429)
      .json({ message: "Too many login attempts. Please try again later." });
  }

  // Generate OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const otpKey = `otp_${email}`;

  // Save OTP in Redis (expires in 5 min)
  await redisClient.setEx(otpKey, 300, otp);

  // Set rate limit key (block for 1 minute)
  await redisClient.setEx(rateLimitKey, 60, "1");

  // Prepare message
  const message = {
    to: email,
    subject:  "Your OTP Code",
    text: `Your OTP code is ${otp}`,
  };

  // Publish to RabbitMQ cloud queue
  await publishToQueue("sendOtpQueue", message);

  return res
    .status(200)
    .json({ message: "OTP sent to your email, valid for 5 minutes" });
});

// ========== VERIFY OTP ==========
export const verifyOtp = TryCatch(async (req, res) => {
  const { email, otp } = req.body;

  const otpKey = `otp_${email}`;
  const storedOtp = await redisClient.get(otpKey);

  if (!storedOtp || storedOtp !== otp) {
    return res.status(400).json({ message: "Invalid or expired OTP" });
  }

  // Delete OTP after verification
  await redisClient.del(otpKey);

  // Find or create user
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({ 
      email, 
      name: email.split("@")[0],
      lastSeen: new Date() // Set last seen on registration
    });
  } else {
    // Update last seen on login
    user.lastSeen = new Date();
    await user.save();
  }

  // Generate JWT token
  const token = generateToken(user);

  return res.status(200).json({
    message: "OTP verified and login successful",
    user:  {
      _id: user._id,
      name: user. name,
      email: user. email,
      lastSeen:  user.lastSeen,
      createdAt: user.createdAt,
    },
    token,
  });
});

// ========== GET MY PROFILE ==========
export const myProfile = TryCatch(async (req, res) => {
  const user = await User.findById(req.user._id).select("-__v");

  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  // Update last seen when user checks profile
  user.lastSeen = new Date();
  await user.save();

  res.status(200).json({ 
    user:  {
      _id: user._id,
      name: user. name,
      email: user. email,
      lastSeen:  user.lastSeen,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    }
  });
});

// ========== UPDATE PROFILE ==========
export const updateProfile = TryCatch(async (req, res) => {
  const user = await User.findById(req.user._id);

  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  if (req.body.name) user.name = req.body.name;
  
  // Update last seen on profile update
  user. lastSeen = new Date();
  await user.save();

  const token = generateToken(user);

  res.status(200).json({
    message: "Profile updated successfully",
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      lastSeen: user.lastSeen,
    },
    token,
  });
});

// ========== GET ALL USERS ==========
export const getAllUsers = TryCatch(async (req, res) => {
  const users = await User. find().select("-__v").sort({ lastSeen: -1 });
  
  // Format users with last seen text
  const now = new Date();
  const usersWithStatus = users.map(user => {
    const lastSeenDate = new Date(user.lastSeen);
    const diffMs = now - lastSeenDate;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    let lastSeenText;
    let isOnline = false;
    
    if (diffMins < 1) {
      lastSeenText = 'Online';
      isOnline = true;
    } else if (diffMins < 60) {
      lastSeenText = `Last seen ${diffMins} minute${diffMins > 1 ?  's' : ''} ago`;
    } else if (diffHours < 24) {
      lastSeenText = `Last seen ${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    } else if (diffDays < 7) {
      lastSeenText = `Last seen ${diffDays} day${diffDays > 1 ? 's' :  ''} ago`;
    } else {
      lastSeenText = `Last seen on ${lastSeenDate.toLocaleDateString()}`;
    }
    
    return {
      _id:  user._id,
      name: user.name,
      email: user.email,
      lastSeen: user.lastSeen,
      lastSeenText,
      isOnline,
      createdAt:  user.createdAt,
    };
  });
  
  res.status(200).json({ 
    users: usersWithStatus,
    count: usersWithStatus.length 
  });
});

// ========== GET A SINGLE USER ==========
export const getAuser = TryCatch(async (req, res) => {
  const user = await User.findById(req.params. id).select("-__v");

  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  // Calculate last seen status
  const now = new Date();
  const lastSeenDate = new Date(user.lastSeen);
  const diffMs = now - lastSeenDate;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math. floor(diffMs / 86400000);
  
  let lastSeenText;
  let isOnline = false;
  
  if (diffMins < 1) {
    lastSeenText = 'Online';
    isOnline = true;
  } else if (diffMins < 60) {
    lastSeenText = `Last seen ${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
  } else if (diffHours < 24) {
    lastSeenText = `Last seen ${diffHours} hour${diffHours > 1 ? 's' :  ''} ago`;
  } else if (diffDays < 7) {
    lastSeenText = `Last seen ${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  } else {
    lastSeenText = `Last seen on ${lastSeenDate.toLocaleDateString()}`;
  }

  res.status(200).json({ 
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      lastSeen: user.lastSeen,
      lastSeenText,
      isOnline,
      createdAt: user. createdAt,
    }
  });
});

// ========== UPDATE LAST SEEN (NEW) ==========
export const updateLastSeen = TryCatch(async (req, res) => {
  const { userId } = req. params;
  
  console. log('⏰ Updating last seen for user:', userId);
  
  const user = await User.findByIdAndUpdate(
    userId,
    { lastSeen: new Date() },
    { new: true }
  ).select("-__v");
  
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }
  
  console.log('✅ Last seen updated:', user.lastSeen);
  
  res.status(200).json({
    message: "Last seen updated",
    user: {
      _id: user._id,
      name: user.name,
      lastSeen: user.lastSeen,
    }
  });
});

// ========== GET USER'S LAST SEEN STATUS (NEW) ==========
export const getUserLastSeen = TryCatch(async (req, res) => {
  const { userId } = req.params;
  
  console.log('🔍 Fetching last seen for user:', userId);
  
  const user = await User.findById(userId).select('name email lastSeen');
  
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }
  
  // Calculate time difference
  const now = new Date();
  const lastSeenDate = new Date(user.lastSeen);
  const diffMs = now - lastSeenDate;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  
  let lastSeenText;
  let isOnline = false;
  
  if (diffMins < 1) {
    lastSeenText = 'Online';
    isOnline = true;
  } else if (diffMins < 60) {
    lastSeenText = `Last seen ${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
  } else if (diffHours < 24) {
    lastSeenText = `Last seen ${diffHours} hour${diffHours > 1 ?  's' : ''} ago`;
  } else if (diffDays < 7) {
    lastSeenText = `Last seen ${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  } else {
    lastSeenText = `Last seen on ${lastSeenDate.toLocaleDateString()}`;
  }
  
  res.status(200).json({
    success: true,
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      lastSeen: user.lastSeen,
      lastSeenText,
      isOnline,
    }
  });
});

// ========== GET MULTIPLE USERS BY IDS (NEW) ==========
export const getUsersByIds = TryCatch(async (req, res) => {
  const { userIds } = req.body;
  
  console.log('🔍 Fetching multiple users:', userIds);
  
  if (!Array.isArray(userIds) || userIds.length === 0) {
    return res.status(400).json({
      message: "userIds must be a non-empty array"
    });
  }
  
  const users = await User. find({ _id: { $in: userIds } }).select("-__v");
  
  const now = new Date();
  const usersData = users.map(user => {
    const diffMins = Math.floor((now - new Date(user.lastSeen)) / 60000);
    
    return {
      _id: user._id,
      name: user. name,
      email: user. email,
      lastSeen:  user.lastSeen,
      isOnline: diffMins < 1,
      createdAt: user.createdAt,
    };
  });
  
  console.log(`✅ Found ${usersData.length} users`);
  
  res.status(200).json({
    success: true,
    count: usersData.length,
    users: usersData
  });
});
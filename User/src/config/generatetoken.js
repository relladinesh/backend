import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();


export const generateToken = (user) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not defined in .env");
  }

  // Use only necessary fields
  const payload = { id: user._id.toString(), email: user.email };

  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "1d" });
};


import jwt from "jsonwebtoken";

/**
 * Auth Middleware
 */
export const isAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    // Check auth header
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Please login - No auth header",
      });
    }

    // Extract token
    const token = authHeader.split(" ")[1];

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log('✅ Token verified:', decoded);

    // Attach user to request
    req.user = {
      _id: decoded.id,
      name: decoded.name,
      email: decoded.email,
    };

    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }
};





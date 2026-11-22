const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const userModel = require("../Models/userModel");

const requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (typeof authHeader !== "string" || !/^Bearer \S+$/.test(authHeader)) {
    return res.status(401).json({
      message: "Authentication required",
    });
  }

  const token = authHeader.slice(7);

  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET_KEY, {
      algorithms: ["HS256"],
    });
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }

  if (!decoded || !mongoose.isObjectIdOrHexString(decoded._id)) {
    return res.status(401).json({
      message: "Invalid token identity",
    });
  }

  try {
    const user = await userModel.findById(decoded._id).select("_id");

    if (!user) {
      return res.status(401).json({
        message: "Account no longer exists",
      });
    }

    req.userId = String(user._id);

    return next();
  } catch (error) {
    return res.status(500).json({
      message: "Authentication service unavailable",
    });
  }
};

module.exports = requireAuth;

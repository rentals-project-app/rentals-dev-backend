const jwt = require("jsonwebtoken");
const db = require("../config/db");

const verifyToken = async (req, res, next) => {
  const token = req.headers["authorization"]?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "Access denied. No token provided." });

  try {
    const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_KEY || "fallback_secret_key_123");
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ message: "Invalid or expired token" });
  }
};

const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    const role = (req.user.role || '').toLowerCase();
    if (allowedRoles.map(r => r.toLowerCase()).includes(role)) {
      return next();
    }
    return res.status(403).json({ message: "Forbidden. Insufficient role privileges." });
  };
};

const requirePermission = (...permissionNames) => {
  return async (req, res, next) => {
    try {
      const userId = req.user.id;
      const userRoles = req.user.roles || [];

      // Admin bypasses all permission checks
      if (userRoles.some(r => r.toLowerCase() === 'admin')) {
        return next();
      }

      // Check if user has any of the required permissions
      const [perms] = await db.query(`
        SELECT DISTINCT p.name
        FROM user_roles ur
        JOIN role_permissions rp ON ur.role_id = rp.role_id
        JOIN permissions p ON rp.permission_id = p.id
        WHERE ur.user_id = ? AND p.name IN (?)
      `, [userId, permissionNames]);

      if (perms.length > 0) {
        return next();
      }

      return res.status(403).json({ message: "Forbidden. You don't have permission to perform this action." });
    } catch (err) {
      return res.status(500).json({ message: "Permission check failed", error: err.message });
    }
  };
};

module.exports = { verifyToken, requirePermission, requireRole };

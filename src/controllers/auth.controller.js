const db = require("../config/db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const Joi = require("joi");
const { OAuth2Client } = require("google-auth-library");
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const { logError, logActivity } = require("../config/services");
const { sendResetOTP } = require("../config/mail");

// Validation Schemas
const registerSchema = Joi.object({
  name: Joi.string().min(2).max(50).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).pattern(new RegExp('^[a-zA-Z0-9]{6,30}$')).required()
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

const getUserPermissions = async (userId) => {
  // Fetch user roles
  const [roleRows] = await db.query(`
    SELECT r.id, r.name
    FROM user_roles ur
    JOIN roles r ON ur.role_id = r.id
    WHERE ur.user_id = ?
  `, [userId]);

  const roles = roleRows.map(r => r.name);
  const roleIds = roleRows.map(r => r.id);

  let permissions = [];
  if (roleIds.length > 0) {
    const [perms] = await db.query(`
      SELECT DISTINCT p.id, p.name, p.group_name, p.web_route_key, p.is_menu_web
      FROM role_permissions rp
      JOIN permissions p ON rp.permission_id = p.id
      WHERE rp.role_id IN (?)
    `, [roleIds]);
    permissions = perms;
  }

  return { roles, permissions };
};

const login = async (req, res) => {
  try {
    const { error } = loginSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    const { email, password } = req.body;

    const [[user]] = await db.query(`
      SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.password
      FROM users u
      WHERE u.email = ?
    `, [email]);

    if (!user) return res.status(401).json({ message: "Invalid email or password" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: "Invalid email or password" });

    if (user.status !== 'active') return res.status(403).json({ message: "Account is " + user.status });

    const { roles, permissions } = await getUserPermissions(user.id);
    const primaryRole = roles.length > 0 ? roles[0] : 'staff';

    const accessToken = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: primaryRole, roles },
      process.env.ACCESS_TOKEN_KEY || "fallback_secret",
      { expiresIn: "15m" }
    );

    const refreshToken = jwt.sign(
      { id: user.id },
      process.env.REFRESH_TOKEN_KEY || "fallback_refresh_secret",
      { expiresIn: "7d" }
    );

    // Store refresh token in DB
    await db.query("UPDATE users SET refresh_token = ? WHERE id = ?", [refreshToken, user.id]);

    // Set HTTP-Only Cookie
    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    const userResponse = { ...user, roles };
    delete userResponse.password;

    await logActivity(user.id, `User "${user.name}" logged in (${primaryRole})`);

    res.json({ 
      message: "Login successfully", 
      token: accessToken, 
      user: userResponse, 
      permissions 
    });
  } catch (err) { logError("auth.login", err.message, res); }
};

const logout = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (userId) {
      await db.query("UPDATE users SET refresh_token = NULL WHERE id = ?", [userId]);
      await logActivity(userId, `User logged out`);
    }
    
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict"
    });
    
    res.json({ message: "Logged out successfully" });
  } catch (err) {
    res.json({ message: "Logged out successfully" });
  }
};

const register = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { error } = registerSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    await conn.beginTransaction();
    const { name, email, password } = req.body;

    const [[existing]] = await conn.query("SELECT id FROM users WHERE email = ?", [email]);
    if (existing) return res.status(400).json({ message: "Email already registered" });

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await conn.query(
      "INSERT INTO users (name, email, password, status) VALUES (?, ?, ?, 'active')",
      [name, email, hashedPassword]
    );
    const userId = result.insertId;

    // Assign default role
    const [[defaultRole]] = await conn.query("SELECT id FROM roles WHERE LOWER(name) IN ('staff', 'manager', 'tenant') LIMIT 1");
    if (defaultRole) {
      await conn.query("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)", [userId, defaultRole.id]);
    }

    await conn.query("INSERT INTO user_profiles (user_id) VALUES (?)", [userId]);

    await conn.commit();
    await logActivity(userId, `New user "${name}" registered (${email})`);

    res.status(201).json({ message: "Registration successful" });
  } catch (err) {
    await conn.rollback();
    logError("auth.register", err.message, res);
  } finally {
    conn.release();
  }
};

const me = async (req, res) => {
  try {
    const userId = req.user.id;
    const [[user]] = await db.query(`
      SELECT 
        u.id, u.name, u.email, u.phone, u.avatar_url, u.status, 
        up.address, up.id_card, up.emergency_contact, up.gender, up.date_of_birth
      FROM users u
      LEFT JOIN user_profiles up ON u.id = up.user_id
      WHERE u.id = ?
    `, [userId]);

    if (!user) return res.status(404).json({ message: "User not found" });

    const { roles, permissions } = await getUserPermissions(userId);
    res.json({ user: { ...user, roles }, permissions });
  } catch (err) { logError("auth.me", err.message, res); }
};

const refreshToken = async (req, res) => {
  try {
    const token = req.cookies.refreshToken;
    if (!token) return res.status(401).json({ message: "Refresh token required" });

    const REFRESH_SECRET = process.env.REFRESH_TOKEN_KEY || "fallback_refresh_secret";
    
    let decoded;
    try {
      decoded = jwt.verify(token, REFRESH_SECRET);
    } catch (err) {
      return res.status(403).json({ message: "Invalid or expired refresh token" });
    }

    const [[user]] = await db.query(`
      SELECT id, name, email, refresh_token FROM users WHERE id = ?
    `, [decoded.id]);

    if (!user || user.refresh_token !== token) {
      return res.status(403).json({ message: "Refresh token is not valid" });
    }

    const { roles, permissions } = await getUserPermissions(user.id);
    const primaryRole = roles.length > 0 ? roles[0] : 'staff';

    const newAccessToken = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: primaryRole, roles },
      process.env.ACCESS_TOKEN_KEY || "fallback_secret",
      { expiresIn: "15m" }
    );

    const newRefreshToken = jwt.sign(
      { id: user.id },
      REFRESH_SECRET,
      { expiresIn: "7d" }
    );

    await db.query("UPDATE users SET refresh_token = ? WHERE id = ?", [newRefreshToken, user.id]);

    // Update Cookie
    res.cookie("refreshToken", newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({ token: newAccessToken });
  } catch (err) {
    logError("auth.refreshToken", err.message, res);
  }
};

const changePassword = async (req, res) => {
  try {
    const schema = Joi.object({
      currentPassword: Joi.string().required(),
      newPassword: Joi.string().min(6).required(),
      confirmPassword: Joi.any().valid(Joi.ref('newPassword')).required()
    });

    const { error, value } = schema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    const [[user]] = await db.query("SELECT id, password FROM users WHERE id = ?", [req.user.id]);
    if (!user) return res.status(404).json({ message: "User not found" });

    const isMatch = await bcrypt.compare(value.currentPassword, user.password);
    if (!isMatch) return res.status(400).json({ message: "Current password is incorrect" });

    const hashedPassword = await bcrypt.hash(value.newPassword, 10);
    await db.query("UPDATE users SET password = ? WHERE id = ?", [hashedPassword, req.user.id]);

    res.json({ message: "Password changed successfully" });
  } catch (err) { logError("auth.changePassword", err.message, res); }
};

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email is required" });

    const [[user]] = await db.query("SELECT id, email, name, password FROM users WHERE email = ?", [email]);

    if (!user) {
      return res.json({ sessionToken: null, message: "If that email is registered, a code has been sent" });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const FORGOT_PASSWORD_SECRET = process.env.FORGOT_PASSWORD_SECRET || process.env.JWT_SECRET || "fallback_secret";

    const sessionToken = jwt.sign(
      { id: user.id, otp },
      FORGOT_PASSWORD_SECRET + user.password,
      { expiresIn: '10m' }
    );

    const result = await sendResetOTP(user.email, otp);

    if (result.success) {
      res.json({ sessionToken, message: "A 6-digit code has been sent to your email", resetLink: result.otp });
    } else {
      res.json({ 
        message: "Email failed to send. For development, use this code: " + otp, 
        sessionToken, 
        resetLink: otp 
      });
    }
  } catch (err) { logError("auth.forgotPassword", err.message, res); }
};

const verifyOtp = async (req, res) => {
  try {
    const { sessionToken, otp } = req.body;
    if (!sessionToken || !otp) return res.status(400).json({ message: "Session token and code are required" });

    const decoded = jwt.decode(sessionToken);
    if (!decoded?.id) return res.status(401).json({ message: "Invalid session. Please request a new code" });

    const [[user]] = await db.query("SELECT id, password FROM users WHERE id = ?", [decoded.id]);
    if (!user) return res.status(404).json({ message: "User not found" });

    const FORGOT_PASSWORD_SECRET = process.env.FORGOT_PASSWORD_SECRET || process.env.JWT_SECRET || "fallback_secret";

    let payload;
    try {
      payload = jwt.verify(sessionToken, FORGOT_PASSWORD_SECRET + user.password);
    } catch {
      return res.status(401).json({ message: "Code has expired or is invalid. Please request a new one" });
    }

    if (String(payload.otp) !== String(otp)) {
      return res.status(401).json({ message: "Incorrect code. Please try again" });
    }

    const resetToken = jwt.sign(
      { id: user.id },
      FORGOT_PASSWORD_SECRET + user.password + '_reset',
      { expiresIn: '15m' }
    );

    res.json({ resetToken, message: "Code verified successfully" });
  } catch (err) { logError("auth.verifyOtp", err.message, res); }
};

const resetPassword = async (req, res) => {
  try {
    const { resetToken, password, confirmPassword } = req.body;
    if (!resetToken || !password) return res.status(400).json({ message: "Reset token and new password are required" });
    if (password !== confirmPassword) return res.status(400).json({ message: "Passwords do not match" });
    
    const decoded = jwt.decode(resetToken);
    if (!decoded?.id) return res.status(401).json({ message: "Invalid reset token" });

    const [[user]] = await db.query("SELECT id, password FROM users WHERE id = ?", [decoded.id]);
    if (!user) return res.status(404).json({ message: "User not found" });

    const FORGOT_PASSWORD_SECRET = process.env.FORGOT_PASSWORD_SECRET || process.env.JWT_SECRET || "fallback_secret";

    try {
      jwt.verify(resetToken, FORGOT_PASSWORD_SECRET + user.password + '_reset');
    } catch {
      return res.status(401).json({ message: "Reset session expired. Please start over" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await db.query("UPDATE users SET password = ? WHERE id = ?", [hashedPassword, user.id]);

    res.json({ message: "Password reset successfully. You can now sign in." });
  } catch (err) { logError("auth.resetPassword", err.message, res); }
};

const googleAuth = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { credential } = req.body;
    if (!credential) return res.status(400).json({ message: "Google credential required" });

    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID || "YOUR_GOOGLE_CLIENT_ID_HERE.apps.googleusercontent.com",
    });
    const payload = ticket.getPayload();
    const { email, name, picture } = payload;

    await conn.beginTransaction();

    const [[user]] = await conn.query(`
      SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.password
      FROM users u
      WHERE u.email = ?
    `, [email]);

    let finalUser = user;

    if (!finalUser) {
      const randomPassword = crypto.randomBytes(16).toString('hex');
      const hashedPassword = await bcrypt.hash(randomPassword, 10);

      const [insertResult] = await conn.query(
        "INSERT INTO users (name, email, password, avatar_url, status) VALUES (?, ?, ?, ?, 'active')",
        [name, email, hashedPassword, picture]
      );
      const userId = insertResult.insertId;

      // Assign default role (role_id 4 or tenant)
      await conn.query("INSERT INTO user_roles (user_id, role_id) VALUES (?, 4)", [userId]);
      await conn.query("INSERT INTO user_profiles (user_id) VALUES (?)", [userId]);

      finalUser = { id: userId, name, email, avatar_url: picture, status: 'active' };
    } else if (finalUser.status !== 'active') {
      await conn.rollback();
      return res.status(403).json({ message: "Account is " + finalUser.status });
    }

    await conn.commit();

    const { roles, permissions } = await getUserPermissions(finalUser.id);
    const primaryRole = roles.length > 0 ? roles[0] : 'tenant';

    const accessToken = jwt.sign(
      { id: finalUser.id, email: finalUser.email, name: finalUser.name, role: primaryRole, roles },
      process.env.ACCESS_TOKEN_KEY || "fallback_secret",
      { expiresIn: "15m" }
    );

    const refreshToken = jwt.sign(
      { id: finalUser.id },
      process.env.REFRESH_TOKEN_KEY || "fallback_refresh_secret",
      { expiresIn: "7d" }
    );

    // Store refresh token in DB
    await db.query("UPDATE users SET refresh_token = ? WHERE id = ?", [refreshToken, finalUser.id]);

    // Set Cookie
    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    const userResponse = { ...finalUser, roles };
    delete userResponse.password;

    await logActivity(finalUser.id, `User "${finalUser.name}" logged in via Google`);

    res.json({ message: "Google Login successful", token: accessToken, user: userResponse, permissions });
  } catch (err) {
    await conn.rollback();
    logError("auth.google", err.message, res);
  } finally {
    conn.release();
  }
};

module.exports = { 
  login, 
  me, 
  register, 
  getUserPermissions, 
  logout, 
  refreshToken,
  changePassword,
  forgotPassword,
  verifyOtp,
  resetPassword,
  googleAuth
};



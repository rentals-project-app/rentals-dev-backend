const db = require("../config/db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const { logError, logActivity } = require("../config/services");
const { sendResetOTP } = require("../config/mail");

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

  // Admin gets all permissions automatically
  const isAdmin = roles.some(r => r.toLowerCase() === 'admin');

  let permissions = [];
  if (isAdmin) {
    const [allPerms] = await db.query("SELECT id, name, group_name, web_route_key, is_menu_web FROM permissions");
    permissions = allPerms;
  } else if (roleIds.length > 0) {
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
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: "Email and password required" });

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

    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: primaryRole, roles },
      process.env.ACCESS_TOKEN_KEY || "fallback_secret",
      { expiresIn: "24h" }
    );

    const userResponse = { ...user, roles };
    delete userResponse.password;

    await logActivity(user.id, `User "${user.name}" logged in (${primaryRole})`);

    res.json({ message: "Login successfully", token, user: userResponse, permissions });
  } catch (err) { logError("auth.login", err.message, res); }
};

const logout = async (req, res) => {
  try {
    await logActivity(req.user.id, `User "${req.user.name}" logged out`);
    res.json({ message: "Logged out successfully" });
  } catch (err) {
    // Even if logging fails, still allow logout
    res.json({ message: "Logged out successfully" });
  }
};

const register = async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ message: "All fields are required" });

    if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });
    if (!/[A-Z]/.test(password)) return res.status(400).json({ message: "Password must contain an uppercase letter" });
    if (!/[a-z]/.test(password)) return res.status(400).json({ message: "Password must contain a lowercase letter" });
    if (!/[0-9]/.test(password)) return res.status(400).json({ message: "Password must contain a number" });

    const [[existing]] = await conn.query("SELECT id FROM users WHERE email = ?", [email]);
    if (existing) return res.status(400).json({ message: "Email already registered" });

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await conn.query(
      "INSERT INTO users (name, email, password, status) VALUES (?, ?, ?, 'active')",
      [name, email, hashedPassword]
    );
    const userId = result.insertId;

    // Assign default role
    const [[defaultRole]] = await conn.query("SELECT id FROM roles WHERE LOWER(name) IN ('staff', 'manager') LIMIT 1");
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

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    if (!currentPassword) return res.status(400).json({ message: "Current password is required" });
    if (!newPassword) return res.status(400).json({ message: "New password is required" });
    if (newPassword !== confirmPassword) return res.status(400).json({ message: "New passwords do not match" });
    if (newPassword.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });
    if (!/[A-Z]/.test(newPassword)) return res.status(400).json({ message: "Password must contain an uppercase letter" });
    if (!/[a-z]/.test(newPassword)) return res.status(400).json({ message: "Password must contain a lowercase letter" });
    if (!/[0-9]/.test(newPassword)) return res.status(400).json({ message: "Password must contain a number" });

    const [[user]] = await db.query("SELECT id, password FROM users WHERE id = ?", [req.user.id]);
    if (!user) return res.status(404).json({ message: "User not found" });

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) return res.status(400).json({ message: "Current password is incorrect" });

    const hashedPassword = await bcrypt.hash(newPassword, 10);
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
    if (!sessionToken) return res.status(400).json({ message: "Session token is required" });
    if (!otp) return res.status(400).json({ message: "Code is required" });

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
    if (!resetToken) return res.status(400).json({ message: "Reset token is required" });
    if (!password) return res.status(400).json({ message: "New password is required" });
    if (password !== confirmPassword) return res.status(400).json({ message: "Passwords do not match" });
    if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });
    if (!/[A-Z]/.test(password)) return res.status(400).json({ message: "Password must contain an uppercase letter" });
    if (!/[a-z]/.test(password)) return res.status(400).json({ message: "Password must contain a lowercase letter" });
    if (!/[0-9]/.test(password)) return res.status(400).json({ message: "Password must contain a number" });
    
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

      // Assign default role (role_id 4)
      await conn.query("INSERT INTO user_roles (user_id, role_id) VALUES (?, 4)", [userId]);
      
      await conn.query("INSERT INTO user_profiles (user_id) VALUES (?)", [userId]);

      finalUser = {
        id: userId,
        name,
        email,
        phone: null,
        avatar_url: picture,
        status: 'active',
      };
    } else if (finalUser.status !== 'active') {
      await conn.rollback();
      return res.status(403).json({ message: "Account is " + finalUser.status });
    }

    await conn.commit();

    const { roles, permissions } = await getUserPermissions(finalUser.id);
    const primaryRole = roles.length > 0 ? roles[0] : 'staff';

    const token = jwt.sign(
      { id: finalUser.id, email: finalUser.email, name: finalUser.name, role: primaryRole, roles },
      process.env.ACCESS_TOKEN_KEY || "fallback_secret",
      { expiresIn: "24h" }
    );

    const userResponse = { ...finalUser, roles };
    delete userResponse.password;

    await logActivity(finalUser.id, `User "${finalUser.name}" logged in via Google (${primaryRole})`);

    res.json({ message: "Google Login successful", token, user: userResponse, permissions });
  } catch (err) {
    await conn.rollback();
    logError("auth.google", err.message, res);
  } finally {
    conn.release();
  }
};

module.exports = { login, me, register, changePassword, forgotPassword, verifyOtp, resetPassword, googleAuth, getUserPermissions, logout };



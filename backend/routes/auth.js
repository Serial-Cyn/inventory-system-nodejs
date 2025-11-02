const expressAuth = require("express");
const authRouter = expressAuth.Router();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { User } = require("../models/User");
const { generateCaptcha } = require("../utils/captcha");

authRouter.get("/captcha", (req, res) => {
  const code = generateCaptcha();
  res.json({ captcha: code });
});

authRouter.post("/login", async (req, res) => {
  try {
    const { username, password, captcha, captchaExpected } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: "Missing fields" });
    if (!captcha || captcha !== captchaExpected)
      return res.status(400).json({ error: "Captcha failed" });
    const user = await User.findOne({ username });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });
    const token = jwt.sign(
      { id: user._id, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );
    res.cookie("token", token, { httpOnly: true });
    res.json({ message: "ok" });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

authRouter.post("/logout", (req, res) => {
  res.clearCookie("token");
  res.json({ message: "logged out" });
});

module.exports.authRouter = authRouter;

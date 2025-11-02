const express = require("express");
const mongooseMain = require("mongoose");
const corsMain = require("cors");
const cookieParser = require("cookie-parser");
const helmetMain = require("helmet");
const bcryptMain = require("bcrypt");
const { User } = require("./models/User");

require("dotenv").config();
const app = express();
app.use(helmetMain());
app.use(corsMain({ origin: "http://localhost:3000", credentials: true }));
app.use(express.json());
app.use(cookieParser());

const { authRouter } = require("./routes/auth");
const { itemsRouter } = require("./routes/items");
const { txRouter } = require("./routes/transactions");

mongooseMain
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => console.error("MongoDB error", err));

(async function seedAdmin() {
  const existing = await User.findOne({ username: "admin" });
  if (!existing) {
    const hash = await bcryptMain.hash("admin", 10);
    const u = new User({ username: "admin", passwordHash: hash });
    await u.save();
    console.log("✅ Admin user seeded (username: admin, password: admin)");
  }
})();

app.use("/auth", authRouter);
app.use("/api/items", itemsRouter);
app.use("/api/transactions", txRouter);

app.get("/", (req, res) => res.send("FastFood Inventory Backend"));
const port = process.env.PORT || 4000;
app.listen(port, () => console.log("Server listening on", port));

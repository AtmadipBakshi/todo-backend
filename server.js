const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const app = express();
app.use(express.json());
app.use(cors());

// ================= REDIS =================
let redisClient = null;

if (process.env.REDIS_URL) {
  const redis = require("redis");

  redisClient = redis.createClient({
    url: process.env.REDIS_URL,
  });

  redisClient.on("error", (err) => {
    console.log("Redis Error:", err.message);
  });

  redisClient.connect()
    .then(() => console.log("Redis Connected ✅"))
    .catch(() => console.log("Redis connection failed"));
} else {
  console.log("Redis disabled (no REDIS_URL)");
}

// ================= MONGODB =================
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.log(err));

// ================= MODELS =================
const UserSchema = new mongoose.Schema({
  email: String,
  password: String,
  isPremium: { type: Boolean, default: false },
});

const User = mongoose.model("User", UserSchema);

const TodoSchema = new mongoose.Schema({
  text: String,
  completed: Boolean,
  userId: String,
});

const Todo = mongoose.model("Todo", TodoSchema);

// ================= AUTH MIDDLEWARE =================
const auth = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) return res.status(401).json("No token provided");

  const token = authHeader.split(" ")[1];

  if (!token) return res.status(401).json("Token missing");

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.id;
    next();
  } catch (err) {
    console.log("JWT ERROR:", err.message);
    return res.status(401).json("Invalid token");
  }
};

// ================= AUTH ROUTES =================
app.post("/signup", async (req, res) => {
  const { email, password } = req.body;

  const hashed = await bcrypt.hash(password, 10);

  const user = new User({ email, password: hashed });

  await user.save();

  res.json("User created");
});

app.post("/login", async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });
  if (!user) return res.status(400).json("User not found");

  const match = await bcrypt.compare(password, user.password);
  if (!match) return res.status(400).json("Wrong password");

  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET);

  res.json({ token });
});

// ================= USER =================
app.get("/me", auth, async (req, res) => {
  const user = await User.findById(req.userId);

  res.json({
    email: user.email,
    isPremium: user.isPremium,
  });
});

// ================= UPGRADE =================
app.post("/upgrade", auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.isPremium = true;
    await user.save();

    res.json({
      message: "Upgraded to Premium 🎉",
      isPremium: true,
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Upgrade failed" });
  }
});

// ================= TODOS =================
app.get("/todos", auth, async (req, res) => {
  const key = `todos:${req.userId}`;

  try {
    if (redisClient) {
      const cached = await redisClient.get(key);
      if (cached) return res.json(JSON.parse(cached));
    }

    const todos = await Todo.find({ userId: req.userId });

    if (redisClient) {
      await redisClient.set(key, JSON.stringify(todos));
    }

    res.json(todos);
  } catch (err) {
    console.log(err);
    res.status(500).json("Error fetching todos");
  }
});

app.post("/todos", auth, async (req, res) => {
  try {
    const todo = new Todo({
      text: req.body.text,
      userId: req.userId,
      completed: false,
    });

    await todo.save();

    if (redisClient) {
      await redisClient.del(`todos:${req.userId}`);
    }

    res.json(todo);
  } catch (err) {
    console.log(err);
    res.status(500).json("Error adding todo");
  }
});

app.delete("/todos/:id", auth, async (req, res) => {
  try {
    await Todo.findByIdAndDelete(req.params.id);

    if (redisClient) {
      await redisClient.del(`todos:${req.userId}`);
    }

    res.json("Deleted");
  } catch (err) {
    console.log(err);
    res.status(500).json("Error deleting todo");
  }
});

// ================= SERVER =================
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
import { Router } from "express";
import { User } from "../models/user.model.ts";
import { formatUserResponse } from "../utils/user.utils.ts";

export const usersRouter = Router();

// Get users list
usersRouter.get("/", async (req, res) => {
  const users = await User.find();
  res.json(formatUserResponse(users));
});

// Sign up a new user
usersRouter.post("/signup", async (req, res) => {
  const { firstName, lastName, email, password, displayName, middleName } =
    req.body;
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(400).json({ message: "User already exists" });
  }
  const newUser = new User({
    firstName,
    lastName,
    email,
    displayName,
    middleName,
  });
  await newUser.save();

  res.json(newUser);
});

// Log in a user
usersRouter.post("/login", async (req, res) => {
  const { firstName, lastName, email, password, displayName, middleName } =
    req.body;
  const user = await User.findOne({ email });
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }
});

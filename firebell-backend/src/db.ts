import mongoose from "mongoose";
import { User } from "./models/user.model.ts";

async function main() {
  await mongoose.connect(
    process.env.MONGO_URI ?? "mongodb://localhost:27017/firebell",
  );
}

main()
  .then(async () => {
    await User.syncIndexes();
    console.log("Connected to MongoDB");
  })
  .catch((err) => {
    console.error("Error connecting to MongoDB:", err);
    process.exit(1);
  });

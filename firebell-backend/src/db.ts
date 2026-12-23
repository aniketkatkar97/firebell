import mongoose from "mongoose";

async function main() {
  await mongoose.connect(
    process.env.MONGO_URI ?? "mongodb://localhost:27017/firebell",
  );
}

main()
  .then(async () => {
    console.log("Connected to MongoDB");
  })
  .catch((err) => {
    console.error("Error connecting to MongoDB:", err);
  });

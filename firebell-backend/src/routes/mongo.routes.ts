import { Router } from "express";
import mongoose from "mongoose";

const mongoRouter = Router();

mongoRouter.get("/", async (req, res) => {
  if (mongoose.connection.readyState === mongoose.STATES.connected) {
    res.status(200);
    res.json({ healthy: true });
  } else {
    res.status(503);
    res.send("MongoDB unavailable!");
  }
});

export default mongoRouter;

import { Router } from "express";
import { usersRouter } from "./users.routes.ts";
import mongoRouter from "./mongo.routes.ts";

// Resources served under /v1. Each router defines its paths relative to the
// resource prefix it is mounted at.
export const v1Router = Router();

v1Router.get("/", async (req, res) => {
  res.json({ apiVersion: "v1" });
});

v1Router.use("/users", usersRouter);
v1Router.use("/readyz", mongoRouter);

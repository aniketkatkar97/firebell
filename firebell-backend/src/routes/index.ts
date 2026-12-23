import { Router } from "express";
import { v1Router } from "./v1.ts";

// Every API version is mounted here, so route files never repeat the prefix.
// To add v2, create routes/v2.ts that reuses the unchanged v1 resource routers
// and mounts the changed ones, then mount it below.
export const apiRouter = Router();

apiRouter.use("/v1", v1Router);

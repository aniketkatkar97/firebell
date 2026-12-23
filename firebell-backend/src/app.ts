import express from "express";
import { apiRouter } from "./routes/index.ts";

export const app = express();

app.use(express.json());
app.use(apiRouter);

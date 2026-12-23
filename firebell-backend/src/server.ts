import "dotenv/config";
import { app } from "./app.ts";
import "./routes/index.ts";
import "./db.ts";

const port = process.env.PORT ?? 8585;

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});

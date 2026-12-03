import express from "express";
import cors from "cors";
import serverless from "serverless-http";
import bodyParser from "body-parser";
import { corsOrigin } from "../../utils";
import { MAX_REQUEST_BODY_SIZE } from "../../constants";
import { loadSecretsOnce } from "../../secrets";
import { router } from "./router";

const app = express();

app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(bodyParser.json({ limit: MAX_REQUEST_BODY_SIZE }));
app.use(
  bodyParser.urlencoded({ limit: MAX_REQUEST_BODY_SIZE, extended: true })
);
app.use("/", router);
app.disable("x-powered-by");

export { app };

const serverlessHandler = serverless(app);

// the deployed function first reads its secrets from SSM Parameter Store (src/secrets.ts)
export const handler: typeof serverlessHandler = async (event, context) => {
  await loadSecretsOnce(["API_KEY", "STORAGE_RESERVATION_SECRET"]);
  return serverlessHandler(event, context);
};

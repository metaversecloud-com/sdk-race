import { Request, Response } from "express";

// Request fields worth logging: they locate the failure and identify no one. The body and query also carry
// displayName, username, profileId and the interactiveNonce credential, which must not reach the logs.
const LOGGED_REQUEST_FIELDS = ["urlSlug", "assetId", "sceneDropId", "uniqueName", "webhookType"];

const pickLoggedFields = (req?: Request) => {
  const fields: Record<string, any> = {};
  for (const source of [req?.query, req?.body] as Record<string, any>[]) {
    for (const key of LOGGED_REQUEST_FIELDS) {
      if (source?.[key] !== undefined && typeof source[key] !== "object") fields[key] = source[key];
    }
  }
  return fields;
};

// One short summary of a thrown value. SDK/Axios errors carry the whole HTTP response (CloudFront HTML pages
// included) and a stack; log only the status and the API's message. Errors rethrown with `cause` are unwrapped.
export const describeError = (error: any) => {
  let root = error;
  while (root?.cause) root = root.cause;
  if (typeof root !== "object" || root === null) return { message: String(root).slice(0, 300) };

  const status = root.status ?? root.response?.status;
  const data = root.data ?? root.response?.data;
  let message = data?.errors?.[0]?.message ?? (typeof data?.message === "string" ? data.message : root.message);
  if (typeof message !== "string") message = String(message);
  if (/<html|<!doctype/i.test(message)) message = "HTML response";

  return {
    status,
    sdkMethod: root.sdkMethod,
    name: root.name,
    message: message.slice(0, 300),
  };
};

export const errorHandler = ({
  error,
  functionName,
  message,
  req,
  res,
}: {
  error: any;
  functionName: string;
  message: string;
  req?: Request;
  res?: Response;
}) => {
  try {
    if (process.env.NODE_ENV === "development") console.error("❌ Error:", error);
    else {
      console.error(
        JSON.stringify({
          errorContext: {
            message,
            functionName,
          },
          requestContext: {
            requestId: (req as any)?.id,
            ...pickLoggedFields(req),
          },
          error: describeError(error),
        }),
      );
    }

    if (res && !res.headersSent) return res.status(error.status || 500).send({ error, message, success: false });
    return { error };
  } catch (e) {
    console.error(JSON.stringify({ errorContext: { message: "Error printing the logs", functionName } }));
    if (res && !res.headersSent) return res.status(500).send({ error: e, message, success: false });
    return { error: e };
  }
};

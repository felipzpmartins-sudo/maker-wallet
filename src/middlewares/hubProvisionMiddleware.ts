import { createHash, timingSafeEqual } from "node:crypto";
import { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/errors";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function hubProvisionMiddleware(
  request: Request,
  _response: Response,
  next: NextFunction
) {
  const providedKey = request.header("x-hub-provision-key") ?? "";
  if (!timingSafeEqual(digest(providedKey), digest(env.HUB_PROVISION_KEY))) {
    throw new AppError(403, "Invalid HUB credentials");
  }
  return next();
}

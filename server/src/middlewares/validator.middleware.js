import { validationResult } from "express-validator";
import { ApiError } from "../utils/api-error.js";

export const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }
  const list = errors.array();
  // The first problem doubles as the message, because that is what forms show.
  throw new ApiError(422, list[0].msg, list.map(({ path, msg }) => ({ [path]: msg })));
};

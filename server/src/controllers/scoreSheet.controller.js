import crypto from "node:crypto";
import { isGoogleAuthConfigured, stateCookieOptions } from "../config/passport.js";
import { MilestoneEvent } from "../models/milestone.models.js";
import { ScoreSheet } from "../models/scoreSheet.models.js";
import { parseSheetLink, readSheet, sheetAccessUrl } from "../services/googleSheet.service.js";
import { previewSheet } from "../services/scorePlan.service.js";
import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../utils/api-response.js";
import { asyncHandler } from "../utils/async-handler.js";

// Syncing takes three steps. The admin is sent to Google to allow one view of
// their sheets, Google sends them back with a code, and the page trades that
// code for a preview. Saving goes through the normal score upload, with only the
// rows the admin saw.
const STATE_COOKIE = "sheetState";
const STATE = /^sheet-[0-9a-f]{48}$/;

export const getScoreSheet = asyncHandler(async (req, res) => {
  const saved = await ScoreSheet.findById("scores").lean();
  return res.status(200).json(new ApiResponse(200, { link: saved?.link ?? "", available: isGoogleAuthConfigured() }, "Marks sheet"));
});

export const startSheetSync = asyncHandler(async (req, res) => {
  if (!isGoogleAuthConfigured()) throw new ApiError(400, "Google isn't set up on this site");
  const link = typeof req.body?.link === "string" ? req.body.link.trim() : "";
  if (link.length > 500 || !parseSheetLink(link)) throw new ApiError(400, "Paste the sheet's link, starting with https://docs.google.com/spreadsheets/");
  await ScoreSheet.updateOne({ _id: "scores" }, { $set: { link } }, { upsert: true });
  const state = `sheet-${crypto.randomBytes(24).toString("hex")}`;
  res.cookie(STATE_COOKIE, state, { ...stateCookieOptions(), maxAge: 10 * 60 * 1000 });
  return res.status(200).json(new ApiResponse(200, { url: sheetAccessUrl({ state, email: req.user.email }) }, "Continue at Google"));
});

// Google answers on the sign-in address. An answer for the sheet goes on to the
// admin page, which checks it below; everything else is a sign-in.
export const returnFromSheetAccess = (req, res, next) => {
  const { state, code } = req.query;
  if (typeof state !== "string" || !STATE.test(state)) return next();
  const answer = typeof code === "string" ? { sheetState: state, sheetCode: code } : { sheetState: state };
  res.set("Cache-Control", "no-store");
  return res.redirect(`${process.env.CLIENT_URL}/workspace/admin?${new URLSearchParams(answer)}`);
};

export const previewSheetSync = asyncHandler(async (req, res) => {
  const { state, code } = req.body ?? {};
  const expected = req.cookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, stateCookieOptions());
  // Only the browser that pressed Sync may use the code.
  if (typeof state !== "string" || !STATE.test(state) || state !== expected) throw new ApiError(400, "That sync ran out. Press Sync again.");
  if (typeof code !== "string" || !code) throw new ApiError(400, "Google wasn't allowed to show your sheets. Press Sync again and choose Allow.");
  const saved = await ScoreSheet.findById("scores").lean();
  if (!saved) throw new ApiError(400, "Paste the sheet's link first");

  const { title, tab, values } = await readSheet({ code, link: saved.link });
  const columns = await previewSheet(values, await MilestoneEvent.find().lean());
  if (!columns) throw new ApiError(400, `The first row of "${tab}" needs an "Enrollment No" column`);
  if (!columns.length) throw new ApiError(400, `The first row of "${tab}" has no score columns, such as "M1 C1 Score (/100)"`);
  return res.status(200).json(new ApiResponse(200, { title, tab, columns }, "Preview"));
});

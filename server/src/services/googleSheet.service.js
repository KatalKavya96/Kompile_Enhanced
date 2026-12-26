// Reads one tab of a Google Sheet as the admin who pressed Sync, with their own
// Google account. The access is view-only, used once and never stored, and
// students are never asked for it.
import { ApiError } from "../utils/api-error.js";

const SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";

// { spreadsheetId, gid }, where gid is the tab, or null when it isn't a sheet's link.
export function parseSheetLink(link) {
  const id = /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,100})(?:[/?#]|$)/.exec(String(link ?? "").trim())?.[1];
  if (!id) return null;
  const gid = /[?&#]gid=(\d+)/.exec(link)?.[1];
  return { spreadsheetId: id, gid: gid === undefined ? null : Number(gid) };
}

// Uses the sign-in callback address, so Google needs no second one registered.
export function sheetAccessUrl({ state, email }) {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: process.env.GOOGLE_CALLBACK_URL,
    response_type: "code",
    access_type: "online",
    scope: SCOPE,
    state,
    login_hint: email,
  })}`;
}

// Google's trouble is reported as 424, because the site hides what a 5xx says.
async function ask(url, options) {
  try {
    const res = await fetch(url, { ...options, signal: AbortSignal.timeout(20_000) });
    return { ok: res.ok, status: res.status, body: await res.json() };
  } catch {
    throw new ApiError(424, "Google didn't answer. Try again in a minute.");
  }
}

async function accessToken(code) {
  const { ok, body } = await ask("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: process.env.GOOGLE_CALLBACK_URL,
      grant_type: "authorization_code",
    }),
  });
  if (!ok || !body.access_token) throw new ApiError(424, "Google's permission ran out. Press Sync again.");
  if (!String(body.scope).split(" ").includes(SCOPE)) throw new ApiError(424, "Google wasn't allowed to show your sheets. Press Sync again and choose Allow.");
  return body.access_token;
}

async function read(path, token) {
  const { ok, status, body } = await ask(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (ok) return body;
  if (body.error?.details?.some((d) => d.reason === "SERVICE_DISABLED")) {
    throw new ApiError(424, "The Google Sheets API is off for this site. Turn it on in Google Cloud (DEPLOY.md, step 2), wait a few minutes, then sync again.");
  }
  if (status === 403 || status === 404) throw new ApiError(424, "That Google account can't open this sheet. Check the link, or pick the account it is shared with.");
  throw new ApiError(424, "Google couldn't read the sheet. Try again in a minute.");
}

// { title, tab, values }, with cells as the text the sheet shows.
export async function readSheet({ code, link }) {
  const { spreadsheetId, gid } = parseSheetLink(link);
  const token = await accessToken(code);
  const { properties, sheets } = await read(`${spreadsheetId}?fields=properties.title,sheets.properties(sheetId,title)`, token);
  const tab = gid === null ? sheets[0] : sheets.find((s) => s.properties.sheetId === gid);
  if (!tab) throw new ApiError(424, "The tab in the link is gone from the sheet. Open the right tab and paste its link.");
  const name = tab.properties.title;
  const range = encodeURIComponent(`'${name.replaceAll("'", "''")}'`);
  const { values = [] } = await read(`${spreadsheetId}/values/${range}`, token);
  return { title: properties.title, tab: name, values };
}

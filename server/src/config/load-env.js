// Import this before anything that reads settings. PUBLIC_URL is the one
// address students open; the settings that depend on it default to it, so they
// can't drift apart. Render provides RENDER_EXTERNAL_URL by itself.
import "dotenv/config";

export function applyPublicUrl(env = process.env) {
  const url = (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || "").trim().replace(/\/+$/, "");
  if (!url) return;
  env.CORS_ORIGIN ||= url;
  env.CLIENT_URL ||= url;
  env.FORGOT_PASSWORD_REDIRECT_URL ||= `${url}/reset-password`;
  env.GOOGLE_CALLBACK_URL ||= `${url}/api/v1/auth/google/callback`;
}

applyPublicUrl();

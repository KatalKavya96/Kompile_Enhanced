// Test-only configuration. Values are dummies; nothing here reaches a real service.
process.env.NODE_ENV = "test";
// A developer's server/.env is still read, and may hold the live database's
// address or the mail key. A value set here wins over that file.
process.env.MONGO_URL = "mongodb://127.0.0.1:1/tests-never-use-this";
process.env.RESEND_API_KEY = "";
process.env.ACCESS_TOKEN_SECRET ||= "test-access-secret";
process.env.ACCESS_TOKEN_EXPIRY ||= "1h";
process.env.REFRESH_TOKEN_SECRET ||= "test-refresh-secret";
process.env.REFRESH_TOKEN_EXPIRY ||= "1d";
process.env.GOOGLE_CLIENT_ID ||= "test-client-id";
process.env.GOOGLE_CLIENT_SECRET ||= "test-client-secret";
process.env.GOOGLE_CALLBACK_URL ||= "http://localhost/api/v1/auth/google/callback";
process.env.CLIENT_URL ||= "http://localhost:5173";
process.env.ALLOWED_EMAIL_DOMAINS = "nst.rishihood.edu.in";
// Most suites log in many times from one test IP; the dedicated rate-limit
// suite sets a low limit and checks that blocking works.
process.env.AUTH_RATE_LIMIT ||= "1000";
process.env.SYNC_RATE_LIMIT ||= "1000";
process.env.WRITE_RATE_LIMIT ||= "1000";
process.env.VERIFY_RATE_LIMIT ||= "1000";
process.env.SUBMISSION_CHECK_RATE_LIMIT ||= "1000";
process.env.AUTH_IP_RATE_LIMIT ||= "10000";
process.env.API_RATE_LIMIT ||= "100000";
process.env.API_IP_RATE_LIMIT ||= "100000";
// Suites empty the database between tests, so nothing may be remembered.
process.env.SHARED_CACHE_MS ||= "0";

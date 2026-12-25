import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../../src/utils/mail.js", async (orig) => ({
  ...(await orig()),
  sendEmail: vi.fn(async () => {}),
}));

const { default: app } = await import("../../src/app.js");
const { User } = await import("../../src/models/user.models.js");
const { sendEmail } = await import("../../src/utils/mail.js");
const { default: passport, cookieStateStore, findOrCreateGoogleUser } = await import("../../src/config/passport.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(async () => {
  await connectTestDb("sessions");
  await User.init();
});
beforeEach(async () => {
  await resetDb();
  vi.clearAllMocks();
});
afterAll(() => disconnectTestDb());

const OLD = "correct-horse-battery";
const NEW = "a-brand-new-password";
const auth = (path) => `/api/v1/auth${path}`;
const cookieValue = (res, name) =>
  res.headers["set-cookie"].find((c) => c.startsWith(`${name}=`)).split(";")[0].split("=")[1];
const mailedToken = () => sendEmail.mock.calls.at(-1)[0].content.link.split("/").at(-1);

describe("sessions", () => {
  it("refresh keeps a student signed in, and each refresh token works once", async () => {
    const user = await createUser();
    const login = await request(app).post(auth("/login")).send({ email: user.email, password: OLD });
    const first = cookieValue(login, "refreshToken");
    const refresh = (token) => request(app).post(auth("/refresh-token")).set("Cookie", `refreshToken=${token}`);

    const res = await refresh(first);
    expect(res.status).toBe(200);
    const access = cookieValue(res, "accessToken");
    expect((await request(app).get(auth("/current-user")).set("Cookie", `accessToken=${access}`)).status).toBe(200);
    expect((await refresh(first)).status).toBe(401);
    expect((await refresh(cookieValue(res, "refreshToken"))).status).toBe(200);
  });

  it("a second device doesn't sign the first one out; logout ends only its own", async () => {
    const user = await createUser();
    const [laptop, phone] = [await loginAs(app, user), await loginAs(app, user)];
    expect((await laptop.post(auth("/refresh-token"))).status).toBe(200);
    await laptop.post(auth("/logout"));
    expect((await laptop.post(auth("/refresh-token"))).status).toBe(401);
    expect((await phone.post(auth("/refresh-token"))).status).toBe(200);
  });

  it("stores no usable token and never returns the session list", async () => {
    const user = await createUser();
    const agent = await loginAs(app, user);
    const { sessions } = await User.findById(user._id).select("+sessions").lean();
    expect(sessions[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect((await agent.get(auth("/current-user"))).body.data.sessions).toBeUndefined();
  });

  it("changing the password signs out every other device at once", async () => {
    const user = await createUser();
    const [mine, thief] = [await loginAs(app, user), await loginAs(app, user)];
    const res = await mine.post(auth("/change-password")).send({ oldPassword: OLD, newPassword: NEW });
    expect(res.status).toBe(200);
    expect((await thief.get(auth("/current-user"))).status).toBe(401);
    expect((await thief.post(auth("/refresh-token"))).status).toBe(401);
    expect((await mine.get(auth("/current-user"))).status).toBe(200);
    expect((await mine.post(auth("/refresh-token"))).status).toBe(200);
  });

  it("resetting the password signs out every device and proves the email", async () => {
    const user = await createUser();
    const thief = await loginAs(app, user);
    await User.updateOne({ _id: user._id }, { $set: { isEmailVerified: false } });
    await request(app).post(auth("/forgot-password")).send({ email: user.email });
    const token = mailedToken();
    expect((await request(app).post(auth(`/reset-password/${token}`)).send({ newPassword: "short" })).status).toBe(422);
    expect((await request(app).post(auth(`/reset-password/${token}`)).send({ newPassword: NEW })).status).toBe(200);
    expect((await thief.get(auth("/current-user"))).status).toBe(401);
    expect((await thief.post(auth("/refresh-token"))).status).toBe(401);
    await loginAs(app, user, NEW);
    expect((await request(app).post(auth(`/reset-password/${token}`)).send({ newPassword: NEW })).status).toBe(400);
  });
});

describe("finding out who has an account", () => {
  it.each(["/forgot-password", "/resend-email-verification"])("%s answers the same for everyone", async (path) => {
    const user = await createUser();
    const known = await request(app).post(auth(path)).send({ email: user.email.toUpperCase() });
    const unknown = await request(app).post(auth(path)).send({ email: "nobody@nst.rishihood.edu.in" });
    expect(known.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect((await request(app).post(auth(path)).send({ email: { a: 1 } })).status).toBe(422);
  });
});

describe("registration", () => {
  const body = (over) => ({
    email: "new@nst.rishihood.edu.in", username: "new_student", password: NEW, confirmPassword: NEW, ...over,
  });

  it.each(["../<b>x", "a b c", "ab", "x".repeat(31), ["abc"]])("refuses the username %j", async (username) => {
    expect((await request(app).post(auth("/register")).send(body({ username }))).status).toBe(422);
  });

  it("two sign-ups for one email at the same moment make one account", async () => {
    const res = await Promise.all([1, 2, 3].map((n) =>
      request(app).post(auth("/register")).send(body({ username: `student_${n}` }))));
    expect(res.map((r) => r.status).sort()).toEqual([201, 409, 409]);
  });

  it("a mail failure doesn't look like a failed sign-up", async () => {
    sendEmail.mockRejectedValueOnce(new Error("mail down"));
    const res = await request(app).post(auth("/register")).send(body());
    expect(res.status).toBe(201);
    expect(res.body.message).toMatch(/Resend/);
  });
});

describe("Google sign-in", () => {
  const profile = (email, verified = true) => ({ id: "10987654321", displayName: "Asha", emails: [{ value: email, verified }] });

  it("takes the account back from someone who signed up with the address first", async () => {
    const squatted = await createUser({ email: "asha@nst.rishihood.edu.in", isEmailVerified: false });
    const user = await findOrCreateGoogleUser(profile("Asha@nst.rishihood.edu.in"));
    expect(String(user._id)).toBe(String(squatted._id));
    const res = await request(app).post(auth("/login")).send({ email: squatted.email, password: OLD });
    expect(res.status).toBe(401);
  });

  it("keeps the password of a student who had already proved the address", async () => {
    const user = await createUser();
    await findOrCreateGoogleUser(profile(user.email));
    await loginAs(app, user);
  });

  it("refuses other domains and addresses Google hasn't verified", async () => {
    expect(await findOrCreateGoogleUser(profile("x@gmail.com"))).toBeNull();
    expect(await findOrCreateGoogleUser(profile("x@nst.rishihood.edu.in", false))).toBeNull();
    expect(await findOrCreateGoogleUser(profile("x@nst.rishihood.edu.in", null))).toBeNull();
  });

  // Everything but Google's own two answers is real.
  const finishWith = async (email) => {
    const strategy = passport._strategy("google");
    vi.spyOn(strategy._oauth2, "getOAuthAccessToken").mockImplementation((code, params, cb) => cb(null, "token", null, {}));
    vi.spyOn(strategy, "userProfile").mockImplementation((token, cb) => cb(null, profile(email)));
    const agent = request.agent(app);
    const start = await agent.get(auth("/google"));
    const state = new URL(start.headers.location).searchParams.get("state");
    const res = await agent.get(auth(`/google/callback?code=x&state=${state}`));
    vi.restoreAllMocks();
    return res;
  };

  it("sends an outside account back to the college-only error", async () => {
    for (const email of ["x@gmail.com", "x@rishihood.edu.in"]) {
      const res = await finishWith(email);
      expect(res.headers.location).toMatch(/\/login\?error=college_only$/);
      expect(String(res.headers["set-cookie"])).not.toMatch(/accessToken=/);
    }
  });

  it("signs a college account in", async () => {
    const res = await finishWith("asha@nst.rishihood.edu.in");
    expect(res.headers.location).toMatch(/\/oauth-success$/);
    expect(cookieValue(res, "accessToken")).toBeTruthy();
  });

  it("a cancelled sign-in is not called a wrong account", async () => {
    const res = await request(app).get(auth("/google/callback?error=access_denied"));
    expect(res.headers.location).toMatch(/\/login\?error=google_auth_failed$/);
  });

  it("a callback only works in the browser that started the sign-in", async () => {
    const start = await request(app).get(auth("/google"));
    const state = new URL(start.headers.location).searchParams.get("state");
    expect(state).toMatch(/^[0-9a-f]{48}$/);
    expect(cookieValue(start, "oauthState")).toBe(state);

    const verdict = (cookies, given) => new Promise((resolve) =>
      cookieStateStore.verify({ cookies, res: { clearCookie() {} } }, given, (err, ok) => resolve(ok)));
    expect(await verdict({ oauthState: state }, state)).toBe(true);
    expect(await verdict({}, state)).toBe(false);
    expect(await verdict({ oauthState: "other" }, state)).toBe(false);
    expect(await verdict({}, undefined)).toBe(false);
  });
});

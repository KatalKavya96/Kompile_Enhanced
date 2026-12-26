import axios from "axios";

const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// The access token lasts 15 minutes. When it runs out the server answers 401, so
// ask for a new one once and repeat the request; the student never notices.
// Several requests can fail together, and each refresh token works only once,
// so they all wait for the same refresh. The lock does that across tabs too.
export const SIGNED_OUT = "kompile:signed-out";
export const NOT_ON_LIST = "kompile:not-on-list";
let refreshing = null;

const refreshSession = () => {
  const refresh = () => axiosInstance.post("/auth/refresh-token");
  refreshing ??= (navigator.locks ? navigator.locks.request("kompile-refresh", refresh) : refresh())
    .finally(() => { refreshing = null; });
  return refreshing;
};

// A 401 from these is an answer, not an expired session.
const NO_REFRESH = ["/auth/login", "/auth/refresh-token"];

axiosInstance.interceptors.response.use(undefined, async (error) => {
  const { config, response } = error;
  if (response?.status !== 401 || !config || config.retried || NO_REFRESH.includes(config.url)) {
    throw error;
  }
  try {
    await refreshSession();
  } catch {
    window.dispatchEvent(new Event(SIGNED_OUT)); // UserProvider clears the user
    throw error;
  }
  return axiosInstance({ ...config, retried: true });
});

// The server answers 403 ONBOARDING_REQUIRED on app routes until a student
// has finished onboarding. Send them there instead of showing an error.
axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error?.response?.status === 403 &&
      error.response.data?.code === "ONBOARDING_REQUIRED" &&
      typeof window !== "undefined" &&
      window.location.pathname !== "/onboarding"
    ) {
      window.location.assign("/onboarding");
    }
    // An admin limited the site to the student list while this page was open.
    if (error?.response?.status === 403 && error.response.data?.code === "NOT_ON_LIST") {
      window.dispatchEvent(new Event(NOT_ON_LIST)); // UserProvider shows the notice
    }
    return Promise.reject(error);
  },
);

export default axiosInstance;

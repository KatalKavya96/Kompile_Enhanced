import axios from "axios";

const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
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
    return Promise.reject(error);
  },
);

export default axiosInstance;

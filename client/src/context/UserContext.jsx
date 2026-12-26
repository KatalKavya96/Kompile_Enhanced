import { createContext, useState, useEffect } from "react";
import { getCurrentUser } from "../api/auth.api";
import { NOT_ON_LIST, SIGNED_OUT } from "../api/axiosInstance";

export const UserContext = createContext();

const defaultUser = {
  name: "",
  fullname: "",
  email: "",
  password: "",
  firstName: "",
  lastName: "",
  bio: "",
  graduationYear: "",
  avatar: "",
  milestone: 0, // the approved one, for showing the name
  platform_data: {

    leetcode: { username: "" },
  },
};

const normalizePlatformData = (data, previousPlatformData = {}) => {
  const platformData = {
    ...defaultUser.platform_data,
    ...previousPlatformData,
    ...(data?.platform_data || {}),
  };

  if (Array.isArray(data?.connectedPlatforms)) {
    data.connectedPlatforms.forEach(({ platform, username, isVerified }) => {
      if (!platform || !username) return;
      platformData[platform] = {
        ...platformData[platform],
        username,
        isVerified: Boolean(isVerified),
      };
    });
  }

  return platformData;
};

export const UserProvider = ({ children }) => {
  const [user, setUser] = useState(defaultUser);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const login = (data) => {
    if (!data) return;
    setUser((prev) => {
      return {
        ...prev,
        id: data._id || data.id || prev.id,
        username: data.username || prev.username,
        name: data.username || data.name || prev.name,
        fullname: data.fullname || prev.fullname,
        email: data.email || prev.email,
        isEmailVerified: data.isEmailVerified ?? prev.isEmailVerified,
        authProvider: data.authProvider || prev.authProvider || "local",
        role: data.role || prev.role || "student",
        onboardingComplete: data.onboardingComplete ?? prev.onboardingComplete ?? false,
        notOnList: data.notOnList ?? prev.notOnList ?? false,
        graduationYear: data.education?.graduationYear ?? prev.graduationYear,
        milestone: data.milestone ?? prev.milestone ?? 0,
        avatar: data.avatar?.url ?? prev.avatar,
        platform_data: normalizePlatformData(data, prev.platform_data),
      };
    });
  };

  // Restore session on page reload using the httpOnly cookie
  useEffect(() => {
    getCurrentUser()
      .then((res) => {
        const data = res?.data || res;
        if (data) login(data);
      })
      .catch(() => {
        // Not authenticated — stay as default user
      })
      .finally(() => {
        setIsAuthLoading(false);
      });
  }, []);

  const logout = () => {
    setUser(defaultUser);
  };

  // The session ended and couldn't be renewed. Clearing the user makes
  // protected pages send the visitor to the login page.
  useEffect(() => {
    window.addEventListener(SIGNED_OUT, logout);
    return () => window.removeEventListener(SIGNED_OUT, logout);
  }, []);

  useEffect(() => {
    const onNotListed = () => setUser((prev) => ({ ...prev, notOnList: true }));
    window.addEventListener(NOT_ON_LIST, onNotListed);
    return () => window.removeEventListener(NOT_ON_LIST, onNotListed);
  }, []);

  const markLeetcodeVerified = () => {
    setUser((prev) => ({
      ...prev,
      platform_data: {
        ...prev.platform_data,
        leetcode: { ...prev.platform_data.leetcode, isVerified: true },
      },
    }));
  };

  const updateBasicInfo = (info) => {
    setUser((prev) => ({
      ...prev,
      ...info,
    }));
  };

  return (
    <UserContext.Provider
      value={{
        user,
        setUser,
        login,
        logout,
        updateBasicInfo,
        markLeetcodeVerified,
        isAuthLoading,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

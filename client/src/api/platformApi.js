import axiosInstance from "./axiosInstance";

export const syncLeetCode = async () => {
  const { data } = await axiosInstance.post("platforms/sync/leetcode");
  return data;
};

export const syncCodeForces = async () => {
  const { data } = await axiosInstance.post("platforms/sync/codeforces");
  return data;
};

export const getUserLeetCodeStats = async (username, { cached } = {}) => {
  const url = username ? `platforms/leetcode/${username}` : "platforms/leetcode";
  const { data } = await axiosInstance.get(url, { params: { cached } });
  return data;
};

export const getUserCodeForcesStats = async (username, { cached } = {}) => {
  const url = username
    ? `platforms/codeforces/${username}`
    : "platforms/codeforces";
  const { data } = await axiosInstance.get(url, { params: { cached } });
  return data;
};

export const getAllUserStats = async (username) => {
  const url = username ? `platforms/stats/${username}` : "platforms/stats";
  const { data } = await axiosInstance.get(url);
  return data;
};

export const syncAll = async (options) => {
  const { data } = await axiosInstance.post("/platforms/sync/all", options);
  return data;
};



export const startLeetcodeVerification = async () => {
  const { data } = await axiosInstance.post("platforms/verify/leetcode/start");
  return data;
};

export const checkLeetcodeVerification = async () => {
  const { data } = await axiosInstance.post("platforms/verify/leetcode/check");
  return data;
};

export const startSubmissionCheck = async () => {
  const { data } = await axiosInstance.post("platforms/verify/leetcode/submission/start");
  return data;
};

export const checkSubmission = async () => {
  const { data } = await axiosInstance.post("platforms/verify/leetcode/submission/check");
  return data;
};

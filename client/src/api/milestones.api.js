import axiosInstance from "./axiosInstance";

export const getMyMilestones = async () => (await axiosInstance.get("milestones/me")).data;
export const getMyProgress = async () => (await axiosInstance.get("milestones/me/progress")).data;
export const getMyHome = async () => (await axiosInstance.get("milestones/me/home")).data.data;
export const getMyScores = async () => (await axiosInstance.get("milestones/me/scores")).data;
export const submitMilestone = async () => (await axiosInstance.post("milestones/submit")).data;
export const getUserMilestones = async (username) =>
  (await axiosInstance.get(`milestones/user/${encodeURIComponent(username)}`)).data;
export const getMilestoneLevels = async () => (await axiosInstance.get("milestones/levels")).data;

import axiosInstance from "./axiosInstance";

export const getAssignments = async () => (await axiosInstance.get("assignments")).data.data;
export const setProblemProgress = async (key, completed) =>
  (await axiosInstance.put(`assignments/problems/${key}`, { completed })).data.data;
export const checkLeetcodeSolves = async () => (await axiosInstance.post("assignments/check")).data.data;
export const getToday = async () => (await axiosInstance.get("assignments/today")).data.data;
export const setProblemRevision = async (key, done) =>
  (await axiosInstance.put(`assignments/problems/${key}/revision`, { done })).data.data;

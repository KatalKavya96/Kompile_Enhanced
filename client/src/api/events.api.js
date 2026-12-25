import axiosInstance from "./axiosInstance";

// Both return a list, even if something other than the API answered.
const asList = ({ data }) => (Array.isArray(data?.data) ? data.data : []);

export const getContests = async (params) =>
  asList(await axiosInstance.get("/events/contests", { params }));

export const getTodayContests = async () =>
  asList(await axiosInstance.get("/events/contests/today"));

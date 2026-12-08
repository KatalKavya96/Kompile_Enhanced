import axiosInstance from "./axiosInstance";

const get = async (url, params) => (await axiosInstance.get(url, { params })).data.data;
const post = async (url, body) => (await axiosInstance.post(url, body)).data;

export const getOverview = () => get("admin/overview");
export const listStudents = (params) => get("admin/students", params);
export const getStudent = (id) => get(`admin/students/${id}`);
export const setStudentLeetcode = async (id, body) => (await axiosInstance.put(`admin/students/${id}/leetcode`, body)).data;
export const listAudit = (params) => get("admin/audit", params);

export const listEvents = () => get("admin/milestones/events");
export const createEvent = (body) => post("admin/milestones/events", body);
export const recordScores = (eventId, scores) => post(`admin/milestones/events/${eventId}/scores`, { scores });
export const listSubmissions = (status = "pending") => get("admin/milestones/submissions", { status });
export const approveSubmission = (id, note) => post(`admin/milestones/submissions/${id}/approve`, { note });
export const rejectSubmission = (id, note) => post(`admin/milestones/submissions/${id}/reject`, { note });
export const getLevels = () => get("milestones/levels");

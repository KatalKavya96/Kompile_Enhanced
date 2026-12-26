import axiosInstance from "./axiosInstance";

const get = async (url, params) => (await axiosInstance.get(url, { params })).data.data;
const post = async (url, body) => (await axiosInstance.post(url, body)).data;

export const getOverview = () => get("admin/overview");
export const listStudents = (params) => get("admin/students", params);
export const getStudent = (id) => get(`admin/students/${id}`);
export const setStudentLeetcode = async (id, body) => (await axiosInstance.put(`admin/students/${id}/leetcode`, body)).data;
export const listNotJoined = () => get("admin/students/not-joined");
export const listNeedsHelp = () => get("admin/students/needs-help");
export const getDropOff = () => get("admin/students/drop-off");
export const getListAccess = () => get("admin/access");
export const setListAccess = async (on) => (await axiosInstance.put("admin/access", { on })).data.data;
export const uploadRoster = async (students) => (await axiosInstance.put("admin/roster", { students })).data.data;
export const removeFromRoster = async (email) => (await axiosInstance.delete(`admin/roster/${encodeURIComponent(email)}`)).data;
export const getAssignmentReport = () => get("admin/assignments");
export const getSystemChecks = () => get("admin/setup");
const download = async (url, params) => (await axiosInstance.get(url, { params, responseType: "blob" })).data;
export const downloadProgress = () => download("admin/students/export");
export const getReport = (params) => get("admin/report", params);
export const downloadReport = (format, params) => download(`admin/report.${format}`, params);
export const listAudit = (params) => get("admin/audit", params);

export const listEvents = () => get("admin/milestones/events");
export const createEvent = (body) => post("admin/milestones/events", body);
export const updateEvent = async (eventId, body) => (await axiosInstance.patch(`admin/milestones/events/${eventId}`, body)).data;
export const deleteEvent = async (eventId) => (await axiosInstance.delete(`admin/milestones/events/${eventId}`)).data;
export const recordScores = (eventId, scores) => post(`admin/milestones/events/${eventId}/scores`, { scores });
export const getScoreSheet = () => get("admin/milestones/sheet");
export const startSheetSync = async (link) => (await post("admin/milestones/sheet/start", { link })).data;
export const previewSheetSync = async (answer) => (await post("admin/milestones/sheet/preview", answer)).data;
export const listEventResults = (eventId) => get(`admin/milestones/events/${eventId}/results`);
export const listSubmissions = (status = "pending") => get("admin/milestones/submissions", { status });
export const approveSubmission = (id, note) => post(`admin/milestones/submissions/${id}/approve`, { note });
export const rejectSubmission = (id, note) => post(`admin/milestones/submissions/${id}/reject`, { note });
export const awardStudent = (id, level) => post(`admin/milestones/students/${id}/award`, { level });
export const setPassMark = async (level, body) => (await axiosInstance.patch(`admin/milestones/levels/${level}/pass-mark`, body)).data;

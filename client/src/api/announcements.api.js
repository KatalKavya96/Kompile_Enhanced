import axiosInstance from "./axiosInstance";

export const getAnnouncements = async () => (await axiosInstance.get("announcements")).data.data.announcements;

// Admins only.
export const getAllAnnouncements = async () => (await axiosInstance.get("admin/announcements")).data.data.announcements;
export const postAnnouncement = async (body) => (await axiosInstance.post("admin/announcements", body)).data;
export const updateAnnouncement = async (id, body) => (await axiosInstance.patch(`admin/announcements/${id}`, body)).data;
export const removeAnnouncement = async (id) => (await axiosInstance.delete(`admin/announcements/${id}`)).data;

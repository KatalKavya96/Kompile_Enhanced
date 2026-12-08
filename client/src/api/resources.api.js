import axiosInstance from "./axiosInstance";

export const listResources = async (category) =>
  (await axiosInstance.get("resources", { params: category ? { category } : {} })).data.data.resources;
export const createResource = async (body) => (await axiosInstance.post("resources", body)).data;
export const deleteResource = async (id) => (await axiosInstance.delete(`resources/${id}`)).data;

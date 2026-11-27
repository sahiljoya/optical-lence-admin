import axios from "axios";
import { handleResponse } from "./authService";
import { getItem } from "@/services/storage";

// One error shape for every call. An error from handleResponse (the server answered with
// error: true) already carries the server's code and data, so it is passed on as it is; before,
// it was rebuilt as a plain Error and lost them (e.g. data.partial_stock, so the "stock is short"
// window on Start picking never opened). Network / HTTP errors get the same fields when present.
const toApiError = (error, fallback) => {
  if (error && !error.isAxiosError && ("code" in error || "data" in error)) return error;
  const body = error?.response?.data;
  const err = new Error(body?.message || body?.error || error?.message || fallback);
  err.code = body?.code;
  err.data = body?.data;
  err.status = error?.response?.status;
  return err;
};

const BACKEND_URL = "https://opticale-backend.onrender.com/api/v1";
// const BACKEND_URL = "http://localhost:8080/api/v1";


/**
 * Make an unauthenticated API request
 * @param {"get"|"post"|"put"|"delete"} method
 * @param {string} url
 * @param {Object} data
 * @param {Object} headers
 * @param {boolean} isFile
 */
export const makeRequest = async (
  method,
  url,
  data = {},
  headers = {},
  isFile = false
) => {
  try {
    const config = {
      method: method.toLowerCase(),
      url: `${BACKEND_URL}${url}`,
      headers: {
        ...(!isFile && { "Content-Type": "application/json" }),
        ...headers,
      },
    };

    if (method.toLowerCase() === "get") {
      if (data && typeof data === "object" && data.params) {
        config.params = data.params;
      } else if (data && typeof data === "object") {
        config.params = data;
      } else if (isFile && typeof isFile === "object" && isFile.params) {
        config.params = isFile.params;
      } else {
        config.params = data || {};
      }
    } else {
      config.data = data;
    }

    const response = await axios(config);
    return handleResponse(response.data);
  } catch (error) {
    throw toApiError(error, "Request failed");
  }
};

export const makeRequestAuth = async (
  method,
  url,
  data = {},
  isFile = false
) => {
  try {
    const token = getItem("admin_token");

    if (!token) {
      throw new Error("Token not found. Please login again.");
    }

    const config = {
      method: method.toLowerCase(),
      url: `${BACKEND_URL}${url}`,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(!isFile && { "Content-Type": "application/json" }),
      },
    };

    if (method.toLowerCase() === "get") {
      if (data && typeof data === "object" && data.params) {
        config.params = data.params;
      } else if (data && typeof data === "object") {
        config.params = data;
      } else if (isFile && typeof isFile === "object" && isFile.params) {
        config.params = isFile.params;
      } else {
        config.params = data || {};
      }
    } else {
      config.data = data;
    }

    const response = await axios(config);
    return handleResponse(response.data);
  } catch (error) {
    throw toApiError(error, "Request failed");
  }
};

export const uploadFiles = async ({
  files = [],
  endpoint = "/uploadImage",
  fieldName = "files",
  isMultiple = true,
}) => {
  if (!files.length) {
    throw new Error("No file selected.");
  }

  const token = getItem("admin_token");

  if (!token) {
    throw new Error("Token not found. Please login again.");
  }

  const formData = new FormData();

  if (isMultiple) {
    files.forEach((file) => {
      formData.append(fieldName, file);
    });
  } else {
    formData.append(fieldName, files[0]);
  }

  try {
    const response = await axios.post(`${BACKEND_URL}${endpoint}`, formData, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    return handleResponse(response.data);
  } catch (error) {
    throw toApiError(error, "Upload failed");
  }
};

/**
 * Dedicated single image upload function
 * Calls POST /uploadImage and returns uploaded image data (imageUrl, imageName)
 * @param {File} file - Image file object to upload
 */
export const uploadImageApi = async (file) => {
  if (!file) {
    throw new Error("No image file selected.");
  }

  const token = getItem("admin_token");
  if (!token) {
    throw new Error("Token not found. Please login again.");
  }

  const formData = new FormData();
  formData.append("file", file);

  try {
    const response = await axios.post(`${BACKEND_URL}/uploadImage`, formData, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    return handleResponse(response.data);
  } catch (error) {
    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      "Image upload failed";

    throw new Error(message);
  }
};

export const downloadFileAuth = async (url, defaultFilename = "download.xlsx") => {
  try {
    const token = getItem("admin_token");
    if (!token) throw new Error("Token not found. Please login again.");

    const response = await axios({
      method: "get",
      url: `${BACKEND_URL}${url}`,
      headers: {
        Authorization: `Bearer ${token}`,
      },
      responseType: "blob",
    });

    // The file's own type (Excel exports, PDF credit notes); Excel when the server does not say.
    const blob = new Blob([response.data], {
      type: response.headers["content-type"] || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;

    let filename = defaultFilename;
    const disposition = response.headers["content-disposition"];
    if (disposition && disposition.indexOf("filename=") !== -1) {
      const filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/;
      const matches = filenameRegex.exec(disposition);
      if (matches != null && matches[1]) {
        filename = matches[1].replace(/['"]/g, "");
      }
    }
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
  } catch (error) {
    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      "File download failed";
    throw new Error(message);
  }
};

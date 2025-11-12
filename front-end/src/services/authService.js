// src/services/authService.js
import axios from "axios";
import { BACKEND_API_URI } from "../utils/constants";

export const login = async (credentials) => {
  try {
    const response = await axios.post(`${BACKEND_API_URI}/login`, credentials);

    // Store token in localStorage if login is successful
    if (response.data.token) {
      localStorage.setItem("token", response.data.token);
      localStorage.setItem("accessToken", response.data.token);
    }

    return response.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.message || "Đã xảy ra lỗi khi đăng nhập"
    );
  }
};

export const register = async (userData) => {
  try {
    const response = await axios.post(`${BACKEND_API_URI}/register`, userData);
    return response.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.message || "Đã xảy ra lỗi khi đăng ký"
    );
  }
};

export const forgotPassword = async (data) => {
  try {
    const response = await axios.post(
      `${BACKEND_API_URI}/forgot-password`,
      data
    );
    return response.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.message ||
        "Đã xảy ra lỗi khi yêu cầu khôi phục mật khẩu"
    );
  }
};

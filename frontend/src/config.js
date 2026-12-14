/**
 * BriefReady API configuration.
 * Local default: Flask backend on this computer.
 * For deployment, set VITE_API_BASE_URL to your Render backend URL.
 */
export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');

export const API_ENDPOINTS = {
  generate: `${API_BASE_URL}/generate`,
  reply: `${API_BASE_URL}/reply`,
  health: `${API_BASE_URL}/health`,
};

export default API_BASE_URL;

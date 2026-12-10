import axios from 'axios';

const defaultApiUrl =
  typeof window !== 'undefined' && window.location.hostname !== 'localhost'
    ? `http://${window.location.hostname}:8000/api/`
    : 'http://127.0.0.1:8000/api/';

const API_BASE_URL = import.meta.env.VITE_API_URL || defaultApiUrl;

const api = axios.create({
  baseURL: API_BASE_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('bizpoa_token');
  if (token) {
    config.headers.Authorization = `Token ${token}`;
  }
  const shopId = localStorage.getItem('bizpoa_shop_id');
  if (shopId) {
    config.headers['X-Shop-Id'] = shopId;
  }
  return config;
});

export default api;

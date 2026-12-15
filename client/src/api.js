import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  timeout: 10000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.error ||
      error.response?.data?.message ||
      error.message ||
      'Ошибка сети';
    return Promise.reject(new Error(message));
  }
);

export const fetchTickets = (params = {}, signal) =>
  api.get('/tickets', { params, signal }).then((r) => r.data);

export const fetchTicket = (id) => api.get(`/tickets/${id}`).then((r) => r.data);

export const createTicket = (data) => api.post('/tickets', data).then((r) => r.data);

export const updateTicket = (id, data) =>
  api.put(`/tickets/${id}`, data).then((r) => r.data);

export const deleteTicket = (id) => api.delete(`/tickets/${id}`).then((r) => r.data);

export const payTicket = (id, data = {}) =>
  api.post(`/tickets/${id}/pay`, data).then((r) => r.data);

export const purchaseTickets = ({ owner, email, quantity }) =>
  api.post('/tickets/purchase', { owner, email, quantity }).then((r) => r.data);

export const exportTicketsCsv = (params = {}) =>
  api.get('/tickets/export', { params, responseType: 'blob' }).then((r) => r.data);

export const fetchAdminTickets = (params = {}) =>
  api.get('/admin/tickets', { params }).then((r) => r.data);

export const fetchAdminUsers = () =>
  api.get('/admin/users').then((r) => r.data);

export const fetchAdminStats = () =>
  api.get('/admin/stats').then((r) => r.data);

export const loginRequest = (email, password) =>
  api.post('/auth/login', { email, password }).then((r) => r.data);

export const registerRequest = (email, password) =>
  api.post('/auth/register', { email, password }).then((r) => r.data);

export default api;

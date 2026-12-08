/**
 * NÉT. Address Service
 * Sổ địa chỉ nhận hàng của tài khoản đang đăng nhập (địa chỉ mặc định luôn đứng đầu danh sách)
 */
import { apiClient } from './api.js';

export const addressService = {
  getProvinces: () => apiClient('/addresses/provinces'),
  getAll: () => apiClient('/addresses'),
  save: ({ id, ...body }) => apiClient(id ? `/addresses/${id}` : '/addresses', { method: id ? 'PUT' : 'POST', body }),
  remove: (id) => apiClient(`/addresses/${id}`, { method: 'DELETE' }),
};

/** "12 Lê Lợi, Phường Thuận Hóa, Huế" */
export const addressText = ({ address, ward, city }) => [address, ward, city].filter(Boolean).join(', ');

import apiClient from './apiClient';

export const productService = {
  async listProducts() {
    const res = await apiClient.get('/products');
    return res.data?.items || [];
  },

  async createProduct(payload) {
    const res = await apiClient.post('/products', payload);
    return res.data;
  },

  async adjustStock(productId, payload) {
    const res = await apiClient.post(`/products/${productId}/adjust`, payload);
    return res.data;
  },
};

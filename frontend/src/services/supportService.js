/**
 * NÉT. Customer Support & Chatbot Service
 */
import { apiClient } from './api.js';

export const supportService = {
  async sendMessage(message) {
    return apiClient('/support/chat', {
      method: 'POST',
      body: { message },
    });
  },

  async createTicket({ name, phone, message, history = [] }) {
    return apiClient('/support/tickets', {
      method: 'POST',
      body: { name, phone, message, history },
    });
  },
};

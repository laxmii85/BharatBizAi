import apiClient from './apiClient';

/**
 * Persistent user-scoped chat & conversation history API client.
 */
export const chatService = {
  async listConversations({ limit = 30, offset = 0 } = {}) {
    const res = await apiClient.get('/chat/conversations', {
      params: { limit, offset },
    });
    return res.data;
  },

  async createConversation({ title = '', language = 'en' } = {}) {
    const res = await apiClient.post('/chat/conversations', {
      title,
      language,
    });
    return res.data;
  },

  async getMessages(conversationId, { limit = 100, offset = 0 } = {}) {
    const res = await apiClient.get(
      `/chat/conversations/${conversationId}/messages`,
      { params: { limit, offset } }
    );
    return res.data;
  },

  async sendMessage({
    conversationId,
    content,
    language = 'en',
    messageType = 'text',
    pendingDraftId = null,
    moduleContext = null,
    signal,
  }) {
    const res = await apiClient.post(
      `/chat/conversations/${conversationId}/messages`,
      {
        content,
        language,
        message_type: messageType,
        pending_draft_id: pendingDraftId,
        module_context: moduleContext,
      },
      { timeout: 120000, signal }
    );
    return res.data;
  },

  async updateConversation(conversationId, updates) {
    const res = await apiClient.patch(
      `/chat/conversations/${conversationId}`,
      updates
    );
    return res.data;
  },

  async deleteConversation(conversationId) {
    const res = await apiClient.delete(
      `/chat/conversations/${conversationId}`
    );
    return res.data;
  },
};

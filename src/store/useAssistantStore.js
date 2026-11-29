import { create } from 'zustand';

function createConversation(title = '') {
  return {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    updatedAt: Date.now(),
    messages: [],
  };
}

/**
 * Assistant chat state: conversations, active thread, loading/error states,
 * transaction drafts attached to messages, duplicate-submission tracking,
 * and dismissible profile reminder.
 */
export const useAssistantStore = create((set, get) => {
  const initialConversation = createConversation();

  return {
    conversations: [initialConversation],
    activeConversationId: initialConversation.id,
    isLoading: false,
    error: null,
    lastFailedPayload: null,
    isProfileReminderDismissed: false,
    submittedDraftIds: [],

    dismissProfileReminder: () => set({ isProfileReminderDismissed: true }),

    startNewConversation: () => {
      const next = createConversation();
      set((state) => ({
        conversations: [next, ...state.conversations],
        activeConversationId: next.id,
        error: null,
        lastFailedPayload: null,
      }));
      return next.id;
    },

    selectConversation: (conversationId) =>
      set({
        activeConversationId: conversationId,
        error: null,
        lastFailedPayload: null,
      }),

    appendUserMessage: ({ conversationId, text, attachmentName }) => {
      const message = {
        id: `msg-${Date.now()}-u`,
        sender: 'user',
        text,
        attachmentName: attachmentName || null,
        createdAt: Date.now(),
      };

      set((state) => ({
        conversations: state.conversations.map((conv) => {
          if (conv.id !== conversationId) return conv;
          return {
            ...conv,
            title: conv.title || text.slice(0, 42),
            updatedAt: Date.now(),
            messages: [...conv.messages, message],
          };
        }),
        error: null,
      }));
    },

    appendAssistantMessage: ({
      conversationId,
      text,
      draft = null,
      advisorData = null,
    }) => {
      const message = {
        id: `msg-${Date.now()}-a`,
        sender: 'assistant',
        text,
        draft,
        advisorData,
        createdAt: Date.now(),
      };

      set((state) => ({
        conversations: state.conversations.map((conv) => {
          if (conv.id !== conversationId) return conv;
          return {
            ...conv,
            updatedAt: Date.now(),
            messages: [...conv.messages, message],
          };
        }),
      }));
    },

    updateDraftInMessage: ({ conversationId, messageId, updater }) => {
      set((state) => ({
        conversations: state.conversations.map((conv) => {
          if (conv.id !== conversationId) return conv;
          return {
            ...conv,
            messages: conv.messages.map((msg) => {
              if (msg.id !== messageId || !msg.draft) return msg;
              const nextDraft =
                typeof updater === 'function'
                  ? updater(msg.draft)
                  : { ...msg.draft, ...updater };
              return { ...msg, draft: nextDraft };
            }),
          };
        }),
      }));
    },

    markDraftSubmitted: (draftId) =>
      set((state) => ({
        submittedDraftIds: state.submittedDraftIds.includes(draftId)
          ? state.submittedDraftIds
          : [...state.submittedDraftIds, draftId],
      })),

    hasDraftBeenSubmitted: (draftId) =>
      get().submittedDraftIds.includes(draftId),

    setLoading: (isLoading) => set({ isLoading }),

    setError: (error, lastFailedPayload = null) =>
      set({ error, lastFailedPayload }),

    clearError: () => set({ error: null, lastFailedPayload: null }),

    resetAssistant: () => {
      const fresh = createConversation();
      set({
        conversations: [fresh],
        activeConversationId: fresh.id,
        isLoading: false,
        error: null,
        lastFailedPayload: null,
        isProfileReminderDismissed: false,
        submittedDraftIds: [],
      });
    },
  };
});

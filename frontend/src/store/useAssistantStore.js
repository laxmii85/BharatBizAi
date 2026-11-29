import { create } from 'zustand';
import { chatService } from '../services/chatService';

function createConversation(title = '') {
  return {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    language: 'en',
    updatedAt: Date.now(),
    messages: [],
    messagesLoaded: true,
    isRemote: false,
  };
}

function mapServerMessage(msg) {
  const followUps = Array.isArray(msg.follow_up_questions)
    ? msg.follow_up_questions
    : Array.isArray(msg.follow_ups)
      ? msg.follow_ups
      : [];
  const meta = msg.metadata || {};
  const isAssistant = (msg.role || msg.sender) === 'assistant';

  return {
    id: msg.id || msg.message_id,
    sender: isAssistant ? 'assistant' : 'user',
    text: msg.message_content ?? msg.text ?? '',
    language: meta.language || 'en',
    attachmentName: null,
    draft: meta.draft ? { ...meta.draft, uiStatus: 'draft' } : null,
    advisorData: isAssistant
      ? {
          status: meta.status || 'ok',
          intent: meta.intent || null,
          kpis: Array.isArray(meta.kpis) ? meta.kpis : null,
          table: meta.table || null,
          evidence: Array.isArray(meta.evidence) ? meta.evidence : null,
          action_route: meta.action_route || null,
          action_label: meta.action_label || null,
          sources: Array.isArray(meta.sources) ? meta.sources : null,
          invoice_preview: meta.invoice_preview || null,
          navigation_action: meta.navigation_action || null,
          report_download_url: meta.report_download_url || null,
          pdf_download_url: meta.pdf_download_url || null,
          sections: Array.isArray(meta.sections) ? meta.sections : null,
          follow_up_questions: followUps,
          follow_ups: followUps,
        }
      : null,
    createdAt: msg.created_at ? new Date(msg.created_at).getTime() : Date.now(),
  };
}

/**
 * Assistant chat state: conversations, active thread, loading/error states,
 * transaction drafts attached to messages, duplicate-submission tracking,
 * and persistent backend synchronization for registered users.
 */
export const useAssistantStore = create((set, get) => {
  const initialConversation = createConversation();

  return {
    conversations: [initialConversation],
    activeConversationId: initialConversation.id,
    isLoading: false,
    isHistoryLoading: false,
    isMessagesLoading: false,
    historyError: null,
    hasLoadedRemoteHistory: false,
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

    loadConversations: async () => {
      set({ isHistoryLoading: true, historyError: null });
      try {
        const data = await chatService.listConversations({ limit: 50, offset: 0 });
        const remoteConvs = Array.isArray(data?.conversations)
          ? data.conversations.map((c) => ({
              id: c.id || c.conversation_id,
              title: c.title || '',
              language: c.language || 'en',
              updatedAt: c.last_message_at
                ? new Date(c.last_message_at).getTime()
                : Date.now(),
              messages: [],
              messagesLoaded: false,
              isRemote: true,
            }))
          : [];

        if (remoteConvs.length === 0) {
          const fresh = createConversation();
          set({
            conversations: [fresh],
            activeConversationId: fresh.id,
            isHistoryLoading: false,
            hasLoadedRemoteHistory: true,
          });
          return;
        }

        const currentActive = get().activeConversationId;
        const targetId = remoteConvs.some((c) => c.id === currentActive)
          ? currentActive
          : remoteConvs[0].id;

        set({
          conversations: remoteConvs,
          activeConversationId: targetId,
          isHistoryLoading: false,
          hasLoadedRemoteHistory: true,
        });

        await get().loadConversationMessages(targetId);
      } catch (err) {
        set({
          isHistoryLoading: false,
          historyError: err?.message || 'Could not load chat history.',
        });
      }
    },

    loadConversationMessages: async (conversationId) => {
      const conv = get().conversations.find((c) => c.id === conversationId);
      if (!conv || !conv.isRemote) return;

      set({ isMessagesLoading: true });
      try {
        const data = await chatService.getMessages(conversationId, {
          limit: 100,
          offset: 0,
        });
        const mapped = Array.isArray(data?.messages)
          ? data.messages.map(mapServerMessage)
          : [];

        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId
              ? { ...c, messages: mapped, messagesLoaded: true }
              : c
          ),
          isMessagesLoading: false,
        }));
      } catch {
        set({ isMessagesLoading: false });
      }
    },

    createRemoteConversation: async ({ title = '', language = 'en' } = {}) => {
      const created = await chatService.createConversation({ title, language });
      const conv = {
        id: created.id || created.conversation_id,
        title: created.title || title,
        language: created.language || language,
        updatedAt: created.last_message_at
          ? new Date(created.last_message_at).getTime()
          : Date.now(),
        messages: [],
        messagesLoaded: true,
        isRemote: true,
      };

      set((state) => ({
        conversations: [conv, ...state.conversations.filter((c) => c.isRemote || c.messages.length > 0)],
        activeConversationId: conv.id,
        error: null,
        lastFailedPayload: null,
      }));
      return conv.id;
    },

    deleteRemoteConversation: async (conversationId) => {
      const conv = get().conversations.find((c) => c.id === conversationId);
      if (conv?.isRemote) {
        await chatService.deleteConversation(conversationId);
      }

      set((state) => {
        const remaining = state.conversations.filter((c) => c.id !== conversationId);
        if (remaining.length === 0) {
          const fresh = createConversation();
          return {
            conversations: [fresh],
            activeConversationId: fresh.id,
          };
        }
        const nextActive =
          state.activeConversationId === conversationId
            ? remaining[0].id
            : state.activeConversationId;
        return {
          conversations: remaining,
          activeConversationId: nextActive,
        };
      });

      const nextActiveId = get().activeConversationId;
      const nextConv = get().conversations.find((c) => c.id === nextActiveId);
      if (nextConv?.isRemote && !nextConv.messagesLoaded) {
        await get().loadConversationMessages(nextActiveId);
      }
    },

    syncConversationFromServer: ({
      conversation,
      userMessage,
      assistantMessage,
    }) => {
      const convId = conversation?.id || conversation?.conversation_id;
      if (!convId) return;

      const mappedUser = userMessage ? mapServerMessage(userMessage) : null;
      const mappedAssistant = assistantMessage
        ? mapServerMessage(assistantMessage)
        : null;

      set((state) => ({
        conversations: state.conversations.map((c) => {
          if (c.id !== convId) return c;
          const nextMessages = [...c.messages];
          if (mappedUser && !nextMessages.some((m) => m.id === mappedUser.id)) {
            nextMessages.push(mappedUser);
          }
          if (
            mappedAssistant &&
            !nextMessages.some((m) => m.id === mappedAssistant.id)
          ) {
            nextMessages.push(mappedAssistant);
          }
          return {
            ...c,
            title: conversation.title || c.title,
            language: conversation.language || c.language,
            updatedAt: Date.now(),
            messagesLoaded: true,
            isRemote: true,
            messages: nextMessages,
          };
        }),
        error: null,
      }));
    },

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
      language = 'en',
    }) => {
      const message = {
        id: `msg-${Date.now()}-a`,
        sender: 'assistant',
        text,
        draft,
        advisorData,
        language,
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
        isHistoryLoading: false,
        isMessagesLoading: false,
        historyError: null,
        hasLoadedRemoteHistory: false,
        error: null,
        lastFailedPayload: null,
        isProfileReminderDismissed: false,
        submittedDraftIds: [],
      });
    },
  };
});

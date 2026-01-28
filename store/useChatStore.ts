'use client'

import { create } from 'zustand'
import type { ChatState } from './types'
import type { MessageEvent, DirectMessageEvent, PresenceEvent } from '@/types/socket'

export const useChatStore = create<ChatState>((set, get) => ({
  // Current user
  currentUser: null,
  setCurrentUser: (user) => set({ currentUser: user }),

  // Workspaces
  workspaces: [],
  activeWorkspaceId: null,
  setWorkspaces: (workspaces) => set({ workspaces }),
  setActiveWorkspace: (workspaceId) => set({ activeWorkspaceId: workspaceId }),

  // Channels
  channels: [],
  activeChannelId: null,
  setChannels: (channels) => set({ channels }),
  setActiveChannel: (channelId) => set({ activeChannelId: channelId }),
  updateChannelUnread: (channelId, count) =>
    set((state) => ({
      channels: state.channels.map((ch) =>
        ch.id === channelId ? { ...ch, unreadCount: count } : ch
      ),
    })),

  // Messages
  messages: {},
  addMessage: (channelId, message) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [channelId]: [...(state.messages[channelId] || []), message],
      },
    })),
  updateMessage: (channelId, message) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [channelId]: (state.messages[channelId] || []).map((msg) =>
          msg.id === message.id ? message : msg
        ),
      },
    })),
  deleteMessage: (channelId, messageId) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [channelId]: (state.messages[channelId] || []).filter(
          (msg) => msg.id !== messageId
        ),
      },
    })),
  setMessages: (channelId, messages) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [channelId]: messages,
      },
    })),
  prependMessages: (channelId, messages) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [channelId]: [...messages, ...(state.messages[channelId] || [])],
      },
    })),

  // Direct Messages
  conversations: [],
  activeConversationId: null,
  directMessages: {},
  setConversations: (conversations) => set({ conversations }),
  setActiveConversation: (conversationId) =>
    set({ activeConversationId: conversationId }),
  addDirectMessage: (conversationId, message) =>
    set((state) => ({
      directMessages: {
        ...state.directMessages,
        [conversationId]: [
          ...(state.directMessages[conversationId] || []),
          message,
        ],
      },
    })),
  setDirectMessages: (conversationId, messages) =>
    set((state) => ({
      directMessages: {
        ...state.directMessages,
        [conversationId]: messages,
      },
    })),
  prependDirectMessages: (conversationId, messages) =>
    set((state) => ({
      directMessages: {
        ...state.directMessages,
        [conversationId]: [
          ...messages,
          ...(state.directMessages[conversationId] || []),
        ],
      },
    })),

  // Presence
  onlineUsers: {},
  updatePresence: (userId, presence) =>
    set((state) => ({
      onlineUsers: {
        ...state.onlineUsers,
        [userId]: presence,
      },
    })),
  bulkUpdatePresence: (presences) =>
    set((state) => {
      const updates = presences.reduce(
        (acc, presence) => {
          acc[presence.userId] = presence
          return acc
        },
        {} as Record<string, PresenceEvent>
      )
      return {
        onlineUsers: {
          ...state.onlineUsers,
          ...updates,
        },
      }
    }),

  // Typing indicators
  typingUsers: {},
  addTypingUser: (channelId, userId, userName) =>
    set((state) => {
      const existing = state.typingUsers[channelId] || []
      if (existing.some((u) => u.userId === userId)) {
        return state
      }
      return {
        typingUsers: {
          ...state.typingUsers,
          [channelId]: [...existing, { userId, userName }],
        },
      }
    }),
  removeTypingUser: (channelId, userId) =>
    set((state) => ({
      typingUsers: {
        ...state.typingUsers,
        [channelId]: (state.typingUsers[channelId] || []).filter(
          (u) => u.userId !== userId
        ),
      },
    })),

  // UI state
  isSidebarOpen: true,
  isThreadPanelOpen: false,
  activeThreadMessageId: null,
  toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
  setThreadPanel: (isOpen, messageId) =>
    set({
      isThreadPanelOpen: isOpen,
      activeThreadMessageId: messageId || null,
    }),

  // Reset
  reset: () =>
    set({
      currentUser: null,
      workspaces: [],
      activeWorkspaceId: null,
      channels: [],
      activeChannelId: null,
      messages: {},
      conversations: [],
      activeConversationId: null,
      directMessages: {},
      onlineUsers: {},
      typingUsers: {},
      isSidebarOpen: true,
      isThreadPanelOpen: false,
      activeThreadMessageId: null,
    }),
}))

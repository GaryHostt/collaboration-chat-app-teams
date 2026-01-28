import type { MessageEvent, DirectMessageEvent, PresenceEvent, TypingEvent } from './socket'

export interface User {
  id: string
  name: string
  email: string
  avatarUrl?: string
  status: 'ONLINE' | 'AWAY' | 'OFFLINE'
  customStatus?: string
  lastSeen?: string
}

export interface Workspace {
  id: string
  name: string
  slug: string
  iconUrl?: string
  role: 'OWNER' | 'ADMIN' | 'MEMBER'
}

export interface Channel {
  id: string
  workspaceId: string
  name: string
  description?: string
  isPrivate: boolean
  unreadCount?: number
}

export interface Conversation {
  id: string
  workspaceId: string
  isGroup: boolean
  name?: string
  members: User[]
  lastMessage?: {
    content: string
    createdAt: string
    userName: string
  }
  unreadCount?: number
}

export interface ChatState {
  // Current user
  currentUser: User | null
  setCurrentUser: (user: User | null) => void

  // Workspaces
  workspaces: Workspace[]
  activeWorkspaceId: string | null
  setWorkspaces: (workspaces: Workspace[]) => void
  setActiveWorkspace: (workspaceId: string) => void

  // Channels
  channels: Channel[]
  activeChannelId: string | null
  setChannels: (channels: Channel[]) => void
  setActiveChannel: (channelId: string) => void
  updateChannelUnread: (channelId: string, count: number) => void

  // Messages
  messages: Record<string, MessageEvent[]>
  addMessage: (channelId: string, message: MessageEvent) => void
  updateMessage: (channelId: string, message: MessageEvent) => void
  deleteMessage: (channelId: string, messageId: string) => void
  setMessages: (channelId: string, messages: MessageEvent[]) => void
  prependMessages: (channelId: string, messages: MessageEvent[]) => void

  // Direct Messages
  conversations: Conversation[]
  activeConversationId: string | null
  directMessages: Record<string, DirectMessageEvent[]>
  setConversations: (conversations: Conversation[]) => void
  setActiveConversation: (conversationId: string) => void
  addDirectMessage: (conversationId: string, message: DirectMessageEvent) => void
  setDirectMessages: (conversationId: string, messages: DirectMessageEvent[]) => void
  prependDirectMessages: (conversationId: string, messages: DirectMessageEvent[]) => void

  // Presence
  onlineUsers: Record<string, PresenceEvent>
  updatePresence: (userId: string, presence: PresenceEvent) => void
  bulkUpdatePresence: (presences: PresenceEvent[]) => void

  // Typing indicators
  typingUsers: Record<string, { userId: string; userName: string }[]>
  addTypingUser: (channelId: string, userId: string, userName: string) => void
  removeTypingUser: (channelId: string, userId: string) => void

  // UI state
  isSidebarOpen: boolean
  isThreadPanelOpen: boolean
  activeThreadMessageId: string | null
  toggleSidebar: () => void
  setThreadPanel: (isOpen: boolean, messageId?: string) => void

  // Reset
  reset: () => void
}

// Shared Socket.io event types between client and server

export interface ServerToClientEvents {
  // Messages
  'message:new': (data: MessageEvent) => void
  'message:update': (data: MessageEvent) => void
  'message:delete': (data: { messageId: string; channelId: string }) => void
  'message:reaction': (data: ReactionEvent) => void

  // Typing indicators
  'typing:start': (data: TypingEvent) => void
  'typing:stop': (data: TypingEvent) => void

  // Presence
  'presence:update': (data: PresenceEvent) => void
  'presence:bulk': (data: PresenceEvent[]) => void

  // Channels
  'channel:update': (data: ChannelEvent) => void
  'channel:create': (data: ChannelEvent) => void

  // Workspace
  'workspace:update': (data: WorkspaceEvent) => void

  // Direct messages
  'dm:new': (data: DirectMessageEvent) => void
  'dm:update': (data: DirectMessageEvent) => void

  // Notifications
  'notification:unread': (data: UnreadCountEvent) => void
}

export interface ClientToServerEvents {
  // Authentication
  'auth:authenticate': (token: string, callback: (success: boolean) => void) => void

  // Join/leave rooms
  'room:join': (room: string) => void
  'room:leave': (room: string) => void

  // Messages
  'message:send': (data: SendMessageData, callback: (result: MessageResult) => void) => void
  'message:edit': (data: EditMessageData) => void
  'message:delete': (messageId: string) => void
  'message:react': (data: ReactData) => void

  // Typing indicators
  'typing:start': (channelId: string) => void
  'typing:stop': (channelId: string) => void

  // Presence
  'presence:update': (status: UserStatus) => void

  // Direct messages
  'dm:send': (data: SendDMData, callback: (result: DMResult) => void) => void
}

export interface InterServerEvents {
  ping: () => void
}

export interface SocketData {
  userId: string
  email: string
  name: string
}

// Event data types
export interface MessageEvent {
  id: string
  channelId: string
  userId: string
  userName: string
  userAvatar?: string
  parentId?: string
  content: string
  type: 'TEXT' | 'IMAGE' | 'FILE' | 'SYSTEM_EVENT'
  isEdited: boolean
  createdAt: string
  updatedAt: string
  reactions?: ReactionData[]
  attachments?: AttachmentData[]
}

export interface ReactionEvent {
  messageId: string
  channelId: string
  userId: string
  userName: string
  emoji: string
  action: 'add' | 'remove'
}

export interface ReactionData {
  emoji: string
  count: number
  users: string[]
}

export interface AttachmentData {
  id: string
  filename: string
  originalName: string
  mimeType: string
  size: number
  url: string
  thumbnailUrl?: string
}

export interface TypingEvent {
  channelId: string
  userId: string
  userName: string
}

export interface PresenceEvent {
  userId: string
  status: UserStatus
  customStatus?: string
  lastSeen?: string
}

export type UserStatus = 'ONLINE' | 'AWAY' | 'OFFLINE'

export interface ChannelEvent {
  id: string
  workspaceId: string
  name: string
  description?: string
  isPrivate: boolean
}

export interface WorkspaceEvent {
  id: string
  name: string
  slug: string
  iconUrl?: string
}

export interface DirectMessageEvent {
  id: string
  conversationId: string
  userId: string
  userName: string
  userAvatar?: string
  content: string
  isEdited: boolean
  createdAt: string
  updatedAt: string
  attachments?: AttachmentData[]
}

export interface UnreadCountEvent {
  channelId?: string
  conversationId?: string
  count: number
}

// Request data types
export interface SendMessageData {
  channelId: string
  content: string
  parentId?: string
  type?: 'TEXT' | 'IMAGE' | 'FILE'
}

export interface EditMessageData {
  messageId: string
  channelId: string
  content: string
}

export interface ReactData {
  messageId: string
  channelId: string
  emoji: string
}

export interface SendDMData {
  conversationId: string
  content: string
}

// Response types
export interface MessageResult {
  success: boolean
  message?: MessageEvent
  error?: string
}

export interface DMResult {
  success: boolean
  message?: DirectMessageEvent
  error?: string
}

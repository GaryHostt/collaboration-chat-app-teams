'use client'

import { useEffect, useState, useRef } from 'react'
import { useChatStore } from '@/store/useChatStore'
import { useSocket, useSocketRoom, useSocketEvent } from '@/hooks/useSocket'
import { useRouter } from 'next/navigation'
import { formatDistanceToNow } from 'date-fns'
import ReactMarkdown from 'react-markdown'

export default function WorkspaceLayout() {
  const router = useRouter()
  const { socket, isConnected } = useSocket()
  
  const currentUser = useChatStore((s) => s.currentUser)
  const workspaces = useChatStore((s) => s.workspaces)
  const activeWorkspaceId = useChatStore((s) => s.activeWorkspaceId)
  const channels = useChatStore((s) => s.channels)
  const activeChannelId = useChatStore((s) => s.activeChannelId)
  const messages = useChatStore((s) => s.messages)
  const typingUsers = useChatStore((s) => s.typingUsers)
  
  const setWorkspaces = useChatStore((s) => s.setWorkspaces)
  const setActiveWorkspace = useChatStore((s) => s.setActiveWorkspace)
  const setChannels = useChatStore((s) => s.setChannels)
  const setActiveChannel = useChatStore((s) => s.setActiveChannel)
  const setMessages = useChatStore((s) => s.setMessages)
  const addMessage = useChatStore((s) => s.addMessage)
  const updateMessage = useChatStore((s) => s.updateMessage)
  const deleteMessage = useChatStore((s) => s.deleteMessage)
  const addTypingUser = useChatStore((s) => s.addTypingUser)
  const removeTypingUser = useChatStore((s) => s.removeTypingUser)

  const [messageInput, setMessageInput] = useState('')
  const [sending, setSending] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [profileName, setProfileName] = useState(currentUser?.name || '')
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(currentUser?.avatarUrl || '')
  const [saving, setSaving] = useState(false)
  const [showCreateChannelModal, setShowCreateChannelModal] = useState(false)
  const [newChannelName, setNewChannelName] = useState('')
  const [newChannelDescription, setNewChannelDescription] = useState('')
  const [newChannelIsPrivate, setNewChannelIsPrivate] = useState(false)
  const [creatingChannel, setCreatingChannel] = useState(false)
  const [showMembersModal, setShowMembersModal] = useState(false)
  const [selectedChannelForMembers, setSelectedChannelForMembers] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const typingTimeoutRef = useRef<NodeJS.Timeout>()

  // Join workspace and channel rooms
  useSocketRoom(activeWorkspaceId ? `workspace:${activeWorkspaceId}` : null)
  useSocketRoom(activeChannelId ? `channel:${activeChannelId}` : null)

  // Socket event handlers
  useSocketEvent('message:new', (message) => {
    addMessage(message.channelId, message)
  })

  useSocketEvent('message:update', (message) => {
    updateMessage(message.channelId, message)
  })

  useSocketEvent('message:delete', ({ messageId, channelId }) => {
    deleteMessage(channelId, messageId)
  })

  useSocketEvent('typing:start', ({ channelId, userId, userName }) => {
    if (userId !== currentUser?.id) {
      addTypingUser(channelId, userId, userName)
    }
  })

  useSocketEvent('typing:stop', ({ channelId, userId }) => {
    removeTypingUser(channelId, userId)
  })

  // Load workspaces on mount
  useEffect(() => {
    fetch('/api/workspaces')
      .then((res) => res.json())
      .then((data) => {
        if (data.workspaces) {
          setWorkspaces(
            data.workspaces.map((w: any) => ({
              id: w.id,
              name: w.name,
              slug: w.slug,
              iconUrl: w.iconUrl,
              role: w.members[0]?.role || 'MEMBER',
            }))
          )
          
          // Set first workspace as active
          if (data.workspaces.length > 0) {
            setActiveWorkspace(data.workspaces[0].id)
          }
        }
      })
  }, [setWorkspaces, setActiveWorkspace])

  // Load channels when workspace changes
  useEffect(() => {
    if (!activeWorkspaceId) return

    fetch(`/api/workspaces/${activeWorkspaceId}/channels`)
      .then((res) => res.json())
      .then((data) => {
        if (data.channels) {
          setChannels(data.channels)
          
          // Set first channel as active
          if (data.channels.length > 0 && !activeChannelId) {
            setActiveChannel(data.channels[0].id)
          }
        }
      })
  }, [activeWorkspaceId, setChannels, setActiveChannel, activeChannelId])

  // Load messages when channel changes
  useEffect(() => {
    if (!activeChannelId) return

    fetch(`/api/channels/${activeChannelId}/messages`)
      .then((res) => res.json())
      .then((data) => {
        if (data.messages) {
          setMessages(activeChannelId, data.messages)
        }
      })
  }, [activeChannelId, setMessages])

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, activeChannelId])

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!messageInput.trim() || !socket || !activeChannelId || sending) return

    setSending(true)
    const content = messageInput.trim()
    setMessageInput('')

    // Stop typing indicator
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
    }
    socket.emit('typing:stop', activeChannelId)

    socket.emit(
      'message:send',
      {
        channelId: activeChannelId,
        content,
        type: 'TEXT',
      },
      (result) => {
        setSending(false)
        if (!result.success) {
          console.error('Failed to send message:', result.error)
          setMessageInput(content) // Restore message on error
        }
      }
    )
  }

  const handleTyping = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMessageInput(e.target.value)

    if (!socket || !activeChannelId) return

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
    }

    // Send typing start
    socket.emit('typing:start', activeChannelId)

    // Auto-stop after 2 seconds
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing:stop', activeChannelId)
    }, 2000)
  }

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
  }

  const handleSaveProfile = async () => {
    if (!currentUser || saving) return
    
    setSaving(true)
    try {
      const response = await fetch(`/api/users/${currentUser.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profileName,
          avatarUrl: profileAvatarUrl || null,
        }),
      })

      if (response.ok) {
        const data = await response.json()
        useChatStore.getState().setCurrentUser(data.user)
        setShowProfileModal(false)
      } else {
        console.error('Failed to update profile')
      }
    } catch (error) {
      console.error('Error updating profile:', error)
    } finally {
      setSaving(false)
    }
  }

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newChannelName.trim() || !activeWorkspaceId || creatingChannel) return

    setCreatingChannel(true)
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/channels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newChannelName.trim(),
          description: newChannelDescription.trim() || undefined,
          isPrivate: newChannelIsPrivate,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        setChannels([...channels, data.channel])
        setActiveChannel(data.channel.id)
        setShowCreateChannelModal(false)
        setNewChannelName('')
        setNewChannelDescription('')
        setNewChannelIsPrivate(false)
      } else {
        const error = await res.json()
        alert(error.error || 'Failed to create channel')
      }
    } catch (error) {
      console.error('Error creating channel:', error)
      alert('Failed to create channel')
    } finally {
      setCreatingChannel(false)
    }
  }

  const canCreateChannels = activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN'

  const activeChannel = channels.find((c) => c.id === activeChannelId)
  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId)
  const channelMessages = activeChannelId ? messages[activeChannelId] || [] : []
  const channelTyping = activeChannelId ? typingUsers[activeChannelId] || [] : []

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <div className="w-64 bg-indigo-900 text-white flex flex-col">
        {/* Workspace Header */}
        <div className="p-4 border-b border-indigo-800">
          <h1 className="font-bold text-lg truncate">
            {activeWorkspace?.name || 'Select Workspace'}
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400' : 'bg-gray-400'}`} />
            <span className="text-xs text-indigo-300">
              {isConnected ? 'Connected' : 'Connecting...'}
            </span>
          </div>
        </div>

        {/* Channels */}
        <div className="flex-1 overflow-y-auto p-3">
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-semibold text-indigo-300 uppercase tracking-wide">
                Channels
              </h2>
              {canCreateChannels && (
                <button
                  onClick={() => setShowCreateChannelModal(true)}
                  className="text-indigo-300 hover:text-white text-xl leading-none"
                  title="Create channel"
                >
                  +
                </button>
              )}
            </div>
            <div className="space-y-1">
              {channels.map((channel) => (
                <div key={channel.id} className="flex items-center gap-1">
                  <button
                    onClick={() => setActiveChannel(channel.id)}
                    className={`flex-1 text-left px-3 py-2 rounded text-sm transition-colors ${
                      channel.id === activeChannelId
                        ? 'bg-indigo-700 text-white'
                        : 'text-indigo-100 hover:bg-indigo-800'
                    }`}
                  >
                    {channel.isPrivate ? '🔒' : '#'} {channel.name}
                  </button>
                  {channel.isPrivate && canCreateChannels && (
                    <button
                      onClick={() => {
                        setSelectedChannelForMembers(channel.id)
                        setShowMembersModal(true)
                      }}
                      className="text-indigo-300 hover:text-white text-xs px-2"
                      title="Manage members"
                    >
                      👥
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* User Profile */}
        <div className="p-4 border-t border-indigo-800 flex items-center justify-between">
          <button
            onClick={() => {
              setProfileName(currentUser?.name || '')
              setProfileAvatarUrl(currentUser?.avatarUrl || '')
              setShowProfileModal(true)
            }}
            className="flex items-center gap-2 flex-1 min-w-0 hover:bg-indigo-800 rounded p-1 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-indigo-700 flex items-center justify-center text-sm font-medium flex-shrink-0">
              {currentUser?.avatarUrl ? (
                <img src={currentUser.avatarUrl} alt={currentUser.name} className="w-full h-full rounded-full object-cover" />
              ) : (
                currentUser?.name.charAt(0).toUpperCase()
              )}
            </div>
            <div className="flex-1 min-w-0 text-left">
              <p className="text-sm font-medium truncate">{currentUser?.name}</p>
              <p className="text-xs text-indigo-300">Click to edit</p>
            </div>
          </button>
          <button
            onClick={handleLogout}
            className="text-indigo-300 hover:text-white text-xs ml-2"
            title="Logout"
          >
            Exit
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Channel Header */}
        <div className="bg-white border-b border-gray-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-gray-900">
            # {activeChannel?.name || 'Select a channel'}
          </h2>
          {activeChannel?.description && (
            <p className="text-sm text-gray-600 mt-1">{activeChannel.description}</p>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {channelMessages.map((message) => (
            <div key={message.id} className="flex gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-500 flex-shrink-0 flex items-center justify-center text-white font-medium">
                {message.userName.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-semibold text-gray-900">{message.userName}</span>
                  <span className="text-xs text-gray-500">
                    {formatDistanceToNow(new Date(message.createdAt), { addSuffix: true })}
                  </span>
                  {message.isEdited && (
                    <span className="text-xs text-gray-400">(edited)</span>
                  )}
                </div>
                <div className="text-gray-800 mt-1 prose prose-sm max-w-none">
                  <ReactMarkdown>{message.content}</ReactMarkdown>
                </div>
              </div>
            </div>
          ))}
          
          {channelTyping.length > 0 && (
            <div className="text-sm text-gray-500 italic">
              {channelTyping.map((t) => t.userName).join(', ')} {channelTyping.length === 1 ? 'is' : 'are'} typing...
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>

        {/* Message Input */}
        <div className="bg-white border-t border-gray-200 px-6 py-4">
          <form onSubmit={handleSendMessage}>
            <input
              type="text"
              value={messageInput}
              onChange={handleTyping}
              disabled={!activeChannelId || sending}
              placeholder={
                activeChannelId
                  ? `Message # ${activeChannel?.name}`
                  : 'Select a channel to start messaging'
              }
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </form>
        </div>
      </div>

      {/* Profile Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setShowProfileModal(false)}>
          <div className="bg-white rounded-lg p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-4">Edit Profile</h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Your name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Avatar URL
                </label>
                <input
                  type="url"
                  value={profileAvatarUrl}
                  onChange={(e) => setProfileAvatarUrl(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="https://example.com/avatar.jpg"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Enter a URL to an image for your profile picture
                </p>
              </div>

              {profileAvatarUrl && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Preview
                  </label>
                  <img 
                    src={profileAvatarUrl} 
                    alt="Avatar preview" 
                    className="w-16 h-16 rounded-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none'
                    }}
                  />
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={handleSaveProfile}
                disabled={saving || !profileName.trim()}
                className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                onClick={() => setShowProfileModal(false)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

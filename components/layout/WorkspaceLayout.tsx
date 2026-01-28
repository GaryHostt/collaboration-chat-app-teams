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
  const [channelMembers, setChannelMembers] = useState<any[]>([])
  const [workspaceMembers, setWorkspaceMembers] = useState<any[]>([])
  const [loadingMembers, setLoadingMembers] = useState(false)
  const [showWorkspaceSettings, setShowWorkspaceSettings] = useState(false)
  const [workspaceSettings, setWorkspaceSettings] = useState({ name: '', iconUrl: '', sidebarColor: '#4F46E5' })
  const [savingWorkspace, setSavingWorkspace] = useState(false)
  const [activeSettingsTab, setActiveSettingsTab] = useState<'members' | 'settings'>('members')
  const [renamingChannelId, setRenamingChannelId] = useState<string | null>(null)
  const [renameChannelName, setRenameChannelName] = useState('')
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
              sidebarColor: w.sidebarColor || '#4F46E5',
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

  // Load members when members modal opens
  useEffect(() => {
    if (!showMembersModal || !selectedChannelForMembers || !activeWorkspaceId) return

    setLoadingMembers(true)
    
    Promise.all([
      fetch(`/api/channels/${selectedChannelForMembers}/members`).then(r => r.json()),
      fetch(`/api/workspaces/${activeWorkspaceId}/channels`).then(r => r.json())
        .then(data => {
          // Get all workspace members
          return fetch(`/api/workspaces/${activeWorkspaceId}`).then(r => r.json())
        })
    ])
      .then(([channelData, workspaceData]) => {
        setChannelMembers(channelData.members || [])
        setWorkspaceMembers(workspaceData.workspace?.members?.map((m: any) => m.user) || [])
      })
      .finally(() => setLoadingMembers(false))
  }, [showMembersModal, selectedChannelForMembers, activeWorkspaceId])

  // Load workspace settings when modal opens
  useEffect(() => {
    if (!showWorkspaceSettings || !activeWorkspaceId) return

    fetch(`/api/workspaces/${activeWorkspaceId}`)
      .then(r => r.json())
      .then(data => {
        if (data.workspace) {
          setWorkspaceSettings({
            name: data.workspace.name || '',
            iconUrl: data.workspace.iconUrl || '',
            sidebarColor: data.workspace.sidebarColor || '#4F46E5'
          })
          setWorkspaceMembers(data.workspace.members?.map((m: any) => ({ ...m.user, role: m.role })) || [])
        }
      })
  }, [showWorkspaceSettings, activeWorkspaceId])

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

  const handleDeleteMessage = (messageId: string) => {
    if (!socket) return
    
    // Optimistically delete the message locally
    if (activeChannelId) {
      deleteMessage(activeChannelId, messageId)
    }
    
    // Emit to server (will broadcast to all users)
    socket.emit('message:delete', messageId)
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

  const handleAddMember = async (userId: string) => {
    if (!selectedChannelForMembers) return

    try {
      const res = await fetch(`/api/channels/${selectedChannelForMembers}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action: 'add' }),
      })

      if (res.ok) {
        // Refresh members list
        const data = await fetch(`/api/channels/${selectedChannelForMembers}/members`).then(r => r.json())
        setChannelMembers(data.members || [])
      } else {
        const error = await res.json()
        alert(error.error || 'Failed to add member')
      }
    } catch (error) {
      console.error('Error adding member:', error)
      alert('Failed to add member')
    }
  }

  const handleRemoveMember = async (userId: string) => {
    if (!selectedChannelForMembers) return

    try {
      const res = await fetch(`/api/channels/${selectedChannelForMembers}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action: 'remove' }),
      })

      if (res.ok) {
        // Refresh members list
        const data = await fetch(`/api/channels/${selectedChannelForMembers}/members`).then(r => r.json())
        setChannelMembers(data.members || [])
      } else {
        const error = await res.json()
        alert(error.error || 'Failed to remove member')
      }
    } catch (error) {
      console.error('Error removing member:', error)
      alert('Failed to remove member')
    }
  }

  const handleUpdateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeWorkspaceId || savingWorkspace) return

    setSavingWorkspace(true)
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: workspaceSettings.name.trim() || undefined,
          iconUrl: workspaceSettings.iconUrl.trim() || undefined,
          sidebarColor: workspaceSettings.sidebarColor || undefined,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        // Update the workspace in state
        setWorkspaces(workspaces.map(w => 
          w.id === activeWorkspaceId 
            ? { ...w, name: data.workspace.name, iconUrl: data.workspace.iconUrl, sidebarColor: data.workspace.sidebarColor }
            : w
        ))
        alert('Workspace updated successfully!')
      } else {
        const error = await res.json()
        alert(error.error || 'Failed to update workspace')
      }
    } catch (error) {
      console.error('Error updating workspace:', error)
      alert('Failed to update workspace')
    } finally {
      setSavingWorkspace(false)
    }
  }

  const handleUpdateMemberRole = async (memberId: string, newRole: string) => {
    if (!activeWorkspaceId) return

    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/members/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      })

      if (res.ok) {
        const data = await res.json()
        // Update the member in state
        setWorkspaceMembers(workspaceMembers.map(m => 
          m.id === memberId 
            ? { ...m, role: newRole }
            : m
        ))
        alert('Member role updated successfully!')
      } else {
        const error = await res.json()
        alert(error.error || 'Failed to update member role')
      }
    } catch (error) {
      console.error('Error updating member role:', error)
      alert('Failed to update member role')
    }
  }

  const handleRenameChannel = async (channelId: string) => {
    if (!renameChannelName.trim()) {
      alert('Channel name cannot be empty')
      return
    }

    try {
      const res = await fetch(`/api/channels/${channelId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: renameChannelName.trim() }),
      })

      if (res.ok) {
        const data = await res.json()
        // Update channels in state
        setChannels(channels.map(c => 
          c.id === channelId 
            ? { ...c, name: data.channel.name }
            : c
        ))
        setRenamingChannelId(null)
        setRenameChannelName('')
      } else {
        const error = await res.json()
        alert(error.error || 'Failed to rename channel')
      }
    } catch (error) {
      console.error('Error renaming channel:', error)
      alert('Failed to rename channel')
    }
  }

  const activeChannel = channels.find((c) => c.id === activeChannelId)
  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId)
  const channelMessages = activeChannelId ? messages[activeChannelId] || [] : []
  const channelTyping = activeChannelId ? typingUsers[activeChannelId] || [] : []
  const canCreateChannels = activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN'

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <div 
        className="w-64 text-white flex flex-col"
        style={{ backgroundColor: activeWorkspace?.sidebarColor || '#4F46E5' }}
      >
        {/* Workspace Header */}
        <div className="p-4 border-b border-indigo-800">
          <div className="flex items-center justify-between mb-2">
            <h1 className="font-bold text-lg truncate flex-1">
              {activeWorkspace?.name || 'Select Workspace'}
            </h1>
            {canCreateChannels && (
              <button
                onClick={() => setShowWorkspaceSettings(true)}
                className="text-indigo-300 hover:text-white text-xl"
                title="Workspace Settings"
              >
                ⚙️
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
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
                <div key={channel.id} className="flex items-center gap-1 group">
                  {renamingChannelId === channel.id ? (
                    <div className="flex-1 flex items-center gap-1 px-2 py-1">
                      <input
                        type="text"
                        value={renameChannelName}
                        onChange={(e) => setRenameChannelName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            handleRenameChannel(channel.id)
                          } else if (e.key === 'Escape') {
                            setRenamingChannelId(null)
                            setRenameChannelName('')
                          }
                        }}
                        className="flex-1 px-2 py-1 text-sm text-gray-900 border border-indigo-300 rounded focus:ring-2 focus:ring-indigo-500"
                        autoFocus
                      />
                      <button
                        onClick={() => handleRenameChannel(channel.id)}
                        className="text-green-500 hover:text-green-600 text-xs px-1"
                        title="Save"
                      >
                        ✓
                      </button>
                      <button
                        onClick={() => {
                          setRenamingChannelId(null)
                          setRenameChannelName('')
                        }}
                        className="text-red-500 hover:text-red-600 text-xs px-1"
                        title="Cancel"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <>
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
                      {canCreateChannels && (
                        <button
                          onClick={() => {
                            setRenamingChannelId(channel.id)
                            setRenameChannelName(channel.name)
                          }}
                          className="opacity-0 group-hover:opacity-100 text-indigo-300 hover:text-white text-xs px-2"
                          title="Rename channel"
                        >
                          ✏️
                        </button>
                      )}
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
                    </>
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
            <div key={message.id} className="flex gap-3 group hover:bg-gray-50 -mx-2 px-2 py-1 rounded">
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
              {message.userId === currentUser?.id && (
                <button
                  onClick={() => handleDeleteMessage(message.id)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-red-500 hover:text-red-700 hover:bg-red-50 rounded px-2 py-1 text-sm"
                  title="Delete message"
                >
                  🗑️
                </button>
              )}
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

      {/* Create Channel Modal */}
      {showCreateChannelModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setShowCreateChannelModal(false)}>
          <div className="bg-white rounded-lg p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-4">Create Channel</h2>
            
            <form onSubmit={handleCreateChannel} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Channel Name
                </label>
                <input
                  type="text"
                  value={newChannelName}
                  onChange={(e) => setNewChannelName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="e.g. marketing"
                  autoFocus
                  required
                />
                <p className="text-xs text-gray-500 mt-1">
                  Use lowercase letters, numbers, and hyphens
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description (Optional)
                </label>
                <textarea
                  value={newChannelDescription}
                  onChange={(e) => setNewChannelDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="What's this channel about?"
                  rows={3}
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isPrivate"
                  checked={newChannelIsPrivate}
                  onChange={(e) => setNewChannelIsPrivate(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="isPrivate" className="text-sm text-gray-700">
                  Make this channel private
                </label>
              </div>
              {newChannelIsPrivate && (
                <p className="text-xs text-gray-500">
                  Only selected members will have access to this channel
                </p>
              )}

              <div className="flex gap-3 mt-6">
                <button
                  type="submit"
                  disabled={creatingChannel || !newChannelName.trim()}
                  className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {creatingChannel ? 'Creating...' : 'Create Channel'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateChannelModal(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Members Management Modal */}
      {showMembersModal && selectedChannelForMembers && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setShowMembersModal(false)}>
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-4">
              Manage Channel Members
            </h2>
            
            {loadingMembers ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-gray-500">Loading...</div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-6">
                {/* Current Members */}
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-2">
                    Current Members ({channelMembers.length})
                  </h3>
                  <div className="space-y-2">
                    {channelMembers.map((member) => (
                      <div key={member.id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white text-sm font-medium">
                            {member.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="text-sm font-medium text-gray-900">{member.name}</div>
                            <div className="text-xs text-gray-500">{member.email}</div>
                          </div>
                        </div>
                        {member.id !== currentUser?.id && (
                          <button
                            onClick={() => handleRemoveMember(member.id)}
                            className="text-red-600 hover:text-red-700 text-sm"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Add Members */}
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-2">
                    Add Members
                  </h3>
                  <div className="space-y-2">
                    {workspaceMembers
                      .filter(wm => !channelMembers.some(cm => cm.id === wm.id))
                      .map((member) => (
                        <div key={member.id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-gray-400 flex items-center justify-center text-white text-sm font-medium">
                              {member.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="text-sm font-medium text-gray-900">{member.name}</div>
                              <div className="text-xs text-gray-500">{member.email}</div>
                            </div>
                          </div>
                          <button
                            onClick={() => handleAddMember(member.id)}
                            className="text-blue-600 hover:text-blue-700 text-sm"
                          >
                            Add
                          </button>
                        </div>
                      ))}
                    {workspaceMembers.filter(wm => !channelMembers.some(cm => cm.id === wm.id)).length === 0 && (
                      <p className="text-sm text-gray-500 italic">All workspace members are already in this channel</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4">
              <button
                onClick={() => setShowMembersModal(false)}
                className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Workspace Settings Modal */}
      {showWorkspaceSettings && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setShowWorkspaceSettings(false)}>
          <div className="bg-white rounded-lg w-full max-w-3xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-2xl font-bold text-gray-900">Workspace Settings</h2>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-200">
              <button
                onClick={() => setActiveSettingsTab('members')}
                className={`px-6 py-3 font-medium ${
                  activeSettingsTab === 'members'
                    ? 'text-blue-600 border-b-2 border-blue-600'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Members ({workspaceMembers.length})
              </button>
              <button
                onClick={() => setActiveSettingsTab('settings')}
                className={`px-6 py-3 font-medium ${
                  activeSettingsTab === 'settings'
                    ? 'text-blue-600 border-b-2 border-blue-600'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Settings
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {activeSettingsTab === 'members' && (
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Workspace Members
                  </h3>
                  <div className="space-y-3">
                    {workspaceMembers.map((member) => (
                      <div key={member.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-full bg-blue-500 flex items-center justify-center text-white text-lg font-medium">
                            {member.avatarUrl ? (
                              <img src={member.avatarUrl} alt={member.name} className="w-full h-full rounded-full object-cover" />
                            ) : (
                              member.name.charAt(0).toUpperCase()
                            )}
                          </div>
                          <div>
                            <div className="font-medium text-gray-900">{member.name}</div>
                            <div className="text-sm text-gray-600">{member.email}</div>
                            <div className="flex items-center gap-2 mt-1">
                              <span className={`text-xs px-2 py-0.5 rounded ${
                                member.status === 'ONLINE' 
                                  ? 'bg-green-100 text-green-700' 
                                  : 'bg-gray-200 text-gray-600'
                              }`}>
                                {member.status}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          {member.id === currentUser?.id ? (
                            <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                              member.role === 'OWNER' 
                                ? 'bg-purple-100 text-purple-700'
                                : member.role === 'ADMIN'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-gray-100 text-gray-700'
                            }`}>
                              {member.role} (You)
                            </span>
                          ) : (
                            <select
                              value={member.role}
                              onChange={(e) => handleUpdateMemberRole(member.id, e.target.value)}
                              className={`px-3 py-1 rounded-full text-sm font-medium border-2 cursor-pointer ${
                                member.role === 'OWNER' 
                                  ? 'bg-purple-100 text-purple-700 border-purple-300'
                                  : member.role === 'ADMIN'
                                  ? 'bg-blue-100 text-blue-700 border-blue-300'
                                  : 'bg-gray-100 text-gray-700 border-gray-300'
                              }`}
                            >
                              <option value="MEMBER">MEMBER</option>
                              <option value="ADMIN">ADMIN</option>
                              {activeWorkspace?.role === 'OWNER' && (
                                <option value="OWNER">OWNER</option>
                              )}
                            </select>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSettingsTab === 'settings' && (
                <div className="space-y-6">
                  <h3 className="text-lg font-semibold text-gray-900">
                    Workspace Settings
                  </h3>
                  <form onSubmit={handleUpdateWorkspace} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Workspace Name
                      </label>
                      <input
                        type="text"
                        value={workspaceSettings.name}
                        onChange={(e) => setWorkspaceSettings({ ...workspaceSettings, name: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="My Workspace"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Workspace Icon URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={workspaceSettings.iconUrl}
                        onChange={(e) => setWorkspaceSettings({ ...workspaceSettings, iconUrl: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="https://example.com/icon.png"
                      />
                      {workspaceSettings.iconUrl && (
                        <div className="mt-2">
                          <img 
                            src={workspaceSettings.iconUrl} 
                            alt="Workspace icon preview" 
                            className="w-16 h-16 rounded object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none'
                            }}
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Sidebar Color
                      </label>
                      <div className="flex items-center gap-4">
                        <input
                          type="color"
                          value={workspaceSettings.sidebarColor}
                          onChange={(e) => setWorkspaceSettings({ ...workspaceSettings, sidebarColor: e.target.value })}
                          className="h-12 w-20 border border-gray-300 rounded cursor-pointer"
                        />
                        <input
                          type="text"
                          value={workspaceSettings.sidebarColor}
                          onChange={(e) => {
                            const value = e.target.value
                            if (/^#[0-9A-Fa-f]{0,6}$/.test(value)) {
                              setWorkspaceSettings({ ...workspaceSettings, sidebarColor: value })
                            }
                          }}
                          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono"
                          placeholder="#4F46E5"
                          maxLength={7}
                        />
                      </div>
                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-gray-600">Quick colors:</span>
                        {['#4F46E5', '#7C3AED', '#2563EB', '#DC2626', '#059669', '#D97706', '#475569'].map(color => (
                          <button
                            key={color}
                            onClick={() => setWorkspaceSettings({ ...workspaceSettings, sidebarColor: color })}
                            className="w-8 h-8 rounded border-2 border-gray-300 hover:border-gray-500"
                            style={{ backgroundColor: color }}
                            title={color}
                          />
                        ))}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingWorkspace || !workspaceSettings.name.trim()}
                      className="w-full bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {savingWorkspace ? 'Saving...' : 'Save Changes'}
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-6 border-t border-gray-200">
              <button
                onClick={() => setShowWorkspaceSettings(false)}
                className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

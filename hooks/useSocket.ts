'use client'

import { useSocket as useSocketContext } from '@/contexts/SocketContext'
import { useEffect } from 'react'
import type { ServerToClientEvents } from '@/types/socket'

export function useSocket() {
  return useSocketContext()
}

// Hook to join/leave rooms automatically
export function useSocketRoom(room: string | null) {
  const { socket, isConnected } = useSocket()

  useEffect(() => {
    if (!socket || !isConnected || !room) return

    socket.emit('room:join', room)

    return () => {
      socket.emit('room:leave', room)
    }
  }, [socket, isConnected, room])
}

// Hook to listen to specific socket events
export function useSocketEvent<K extends keyof ServerToClientEvents>(
  event: K,
  handler: ServerToClientEvents[K]
) {
  const { socket } = useSocket()

  useEffect(() => {
    if (!socket) return

    socket.on(event, handler as any)

    return () => {
      socket.off(event, handler as any)
    }
  }, [socket, event, handler])
}

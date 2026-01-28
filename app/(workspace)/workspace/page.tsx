'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { SocketProvider } from '@/contexts/SocketContext'
import { useChatStore } from '@/store/useChatStore'
import WorkspaceLayout from '@/components/layout/WorkspaceLayout'

export default function WorkspacePage() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const setCurrentUser = useChatStore((s) => s.setCurrentUser)

  useEffect(() => {
    // Get current user and token
    Promise.all([
      fetch('/api/auth/me').then((res) => res.ok ? res.json() : null),
      fetch('/api/auth/token').then((res) => res.ok ? res.json() : null)
    ])
      .then(([userData, tokenData]) => {
        if (userData?.user && tokenData?.token) {
          setCurrentUser(userData.user)
          setToken(tokenData.token)
          setLoading(false)
        } else {
          router.push('/login')
        }
      })
      .catch(() => {
        router.push('/login')
      })
  }, [router, setCurrentUser])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <SocketProvider token={token}>
      <WorkspaceLayout />
    </SocketProvider>
  )
}

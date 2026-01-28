import { redirect } from 'next/navigation'

export default function Home() {
  // Redirect to workspace or auth
  redirect('/login')
}

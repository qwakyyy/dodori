import { useEffect, useRef, useState } from 'react'
import { signOut, supabase, sync } from './sync.js'

// 로그인하면 단어나 일기가 바뀔 때마다, 그리고 이 탭으로 돌아올 때마다 서버와 맞춘다.
export default function Account({ words, diary }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const timer = useRef(0)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    clearTimeout(timer.current)
    if (!user) return
    const run = () => sync().then(() => setStatus(''), (err) => {
      console.error(err)
      setStatus('동기화하지 못했어요. 이 기기에는 저장돼 있어요.')
    })
    // 연달아 고칠 때 한 번만 보낸다.
    timer.current = setTimeout(run, 1000)
    const visible = () => document.visibilityState === 'visible' && run()
    document.addEventListener('visibilitychange', visible)
    return () => document.removeEventListener('visibilitychange', visible)
  }, [user, words, diary])

  async function signIn() {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } })
    if (error) setStatus('구글 로그인을 열지 못했어요. 다시 시도해주세요.')
  }

  async function handleSignOut() {
    setBusy(true)
    try {
      await signOut()
      setStatus('')
    } catch (err) {
      console.error(err)
      setStatus('단어를 올리지 못해서 로그아웃하지 않았어요. 다시 시도해주세요.')
    }
    setBusy(false)
  }

  return (
    <section className="account" aria-label="계정">
      {user ? (
        <p>
          <span className="lead">{user.email}</span>
          <button type="button" className="quiet" onClick={handleSignOut} disabled={busy}>{busy ? '단어 올리는 중…' : '로그아웃'}</button>
        </p>
      ) : (
        <p>
          <span className="lead">로그인하면 기기끼리 단어를 맞춰요.</span>
          <button type="button" className="google" onClick={signIn}>구글로 로그인</button>
        </p>
      )}
      <p role="status" className="hint">{status}</p>
    </section>
  )
}

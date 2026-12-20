import { useState, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { listDiary, listWords } from './db.js'
import Account from './Account.jsx'
import { supabase } from './sync.js'
import Collect from './Collect.jsx'
import Diary from './Diary.jsx'
import EditDialog from './EditDialog.jsx'
import Grid from './Grid.jsx'
import Practice from './Practice.jsx'

// 라이트/다크를 바꾸고 기억한다. 캔버스는 'themechange'를 듣고 다시 그린다.
function ThemeButton() {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches && localStorage.theme !== 'light' || localStorage.theme === 'dark')

  function toggle() {
    const next = dark ? 'light' : 'dark'
    document.documentElement.style.colorScheme = next
    localStorage.theme = next
    setDark(!dark)
    dispatchEvent(new Event('themechange'))
  }

  return (
    <button className="theme" onClick={toggle} aria-label={dark ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기'}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" fill={dark ? 'none' : 'currentColor'} />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    </button>
  )
}

const TABS = { '#collect': '단어 모으기', '#practice': '써보기', '#diary': '일기', '#grid': '기억 격자' }

// 탭을 주소(#)에 두면 새로고침과 뒤로 가기가 그대로 동작한다.
function subscribe(onChange) {
  addEventListener('hashchange', onChange)
  return () => removeEventListener('hashchange', onChange)
}

export default function App() {
  const words = useLiveQuery(listWords)
  const diary = useLiveQuery(listDiary)
  const [editing, setEditing] = useState(null)
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  const tab = hash in TABS ? hash : '#collect'

  return (
    <main>
      <ThemeButton />
      <header>
        <h1>도돌이</h1>
        <p>모은 단어를 내 말로</p>
      </header>
      {supabase && <Account words={words} diary={diary} />}

      <nav>
        {Object.entries(TABS).map(([href, name]) => (
          <a key={href} href={href} aria-current={tab === href ? 'page' : undefined}>{name}</a>
        ))}
      </nav>

      {/* 탭을 옮겨도 쓰던 내용이 남도록 숨기기만 한다. */}
      <div className="collect" hidden={tab !== '#collect'}><Collect words={words} onEdit={setEditing} /></div>
      <div hidden={tab !== '#practice'}><Practice words={words} onEdit={setEditing} /></div>
      <div hidden={tab !== '#diary'}><Diary words={words} diary={diary} /></div>
      {tab === '#grid' && words && <Grid words={words} />}

      {editing && <EditDialog word={editing} onClose={() => setEditing(null)} />}

      <footer>
        사전 뜻풀이: <a href="https://krdict.korean.go.kr">국립국어원 한국어기초사전</a> (
        <a href="https://creativecommons.org/licenses/by-sa/2.0/kr/">CC BY-SA 2.0 KR</a>) · 글꼴: 마포꽃섬(마포구)
      </footer>
    </main>
  )
}

import { useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { listWords } from './db.js'
import Collect from './Collect.jsx'
import Practice from './Practice.jsx'

const TABS = { '#collect': '단어 모으기', '#practice': '써보기' }

// 탭을 주소(#)에 두면 새로고침과 뒤로 가기가 그대로 동작한다.
function subscribe(onChange) {
  addEventListener('hashchange', onChange)
  return () => removeEventListener('hashchange', onChange)
}

export default function App() {
  const words = useLiveQuery(listWords)
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  const tab = hash in TABS ? hash : '#collect'

  return (
    <main>
      <header>
        <h1>도돌이</h1>
        <p>모은 단어를 내 말로</p>
      </header>

      <nav>
        {Object.entries(TABS).map(([href, name]) => (
          <a key={href} href={href} aria-current={tab === href ? 'page' : undefined}>{name}</a>
        ))}
      </nav>

      {/* 탭을 옮겨도 쓰던 내용이 남도록 숨기기만 한다. */}
      <div hidden={tab !== '#collect'}><Collect words={words} /></div>
      <div hidden={tab !== '#practice'}><Practice words={words} /></div>

      <footer>
        사전 뜻풀이: <a href="https://krdict.korean.go.kr">국립국어원 한국어기초사전</a> (
        <a href="https://creativecommons.org/licenses/by-sa/2.0/kr/">CC BY-SA 2.0 KR</a>)
      </footer>
    </main>
  )
}

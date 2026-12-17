import { useEffect, useState } from 'react'
import { addWord, deleteWord } from './db.js'
import { lookup } from './dict.js'
import { formatDate, readForm } from './format.js'
import { STAGES, stageOf } from './stages.js'

const EMPTY = { meaning: '', pos: '', senseId: null }

export default function Collect({ words, onEdit }) {
  const [error, setError] = useState('')
  const [word, setWord] = useState('')
  // senseId가 있으면 사전에서 고른 그대로, 없으면 직접 쓰거나 고친 뜻이다.
  const [entry, setEntry] = useState(EMPTY)
  const [dict, setDict] = useState({ status: 'idle' })

  const query = word.trim()
  useEffect(() => {
    setDict({ status: 'idle' })
    if (!query) return
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      setDict({ status: 'loading' })
      try {
        const senses = await lookup(query, ctrl.signal)
        if (ctrl.signal.aborted) return
        setDict({ status: 'done', senses })
        // 뜻이 하나뿐이면 바로 채운다. 이미 직접 쓴 뜻은 덮어쓰지 않는다.
        if (senses.length === 1) setEntry((prev) => (prev.meaning.trim() ? prev : fromSense(senses[0])))
      } catch (err) {
        if (ctrl.signal.aborted) return
        console.error(err)
        // fetch 실패(TypeError)와 시간 초과(DOMException)는 영어 메시지라 바꿔 보여준다.
        const message = err.constructor === Error ? err.message : '사전에 연결하지 못했어요.'
        setDict({ status: 'error', message })
      }
    }, 400)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [query])

  function handleWordChange(e) {
    setWord(e.target.value)
    if (e.target.value.trim() === query) return
    // 단어가 바뀌면 이전 단어의 품사와 사전 뜻은 버리고, 직접 쓴 뜻만 남긴다.
    setEntry((prev) => (prev.senseId ? EMPTY : { ...prev, pos: '' }))
  }

  function handleMeaningChange(e) {
    const meaning = e.target.value
    setEntry((prev) => ({ meaning, pos: meaning.trim() ? prev.pos : '', senseId: null }))
  }

  const topics = [...new Set(words?.map((w) => w.topic).filter(Boolean))]

  async function handleSubmit(e) {
    e.preventDefault()
    const form = e.currentTarget
    const fields = readForm(form)
    // required는 공백만 입력한 경우를 통과시킨다.
    if (!fields.word || !fields.meaning) {
      setError('단어와 뜻을 적어주세요.')
      return
    }
    try {
      await addWord({ ...fields, pos: entry.pos })
    } catch (err) {
      console.error(err)
      setError('저장하지 못했어요. 적은 내용은 그대로 있으니 다시 시도해주세요.')
      return
    }
    setError('')
    form.reset()
    setWord('')
    setEntry(EMPTY)
    form.elements.word.focus()
    // 저장 공간이 부족할 때 브라우저가 단어장을 지우지 않도록 요청한다.
    navigator.storage?.persist?.().catch(() => {})
  }

  async function handleDelete({ id, word }) {
    if (!confirm(`'${word}'을(를) 지울까요?`)) return
    try {
      await deleteWord(id)
      setError('')
    } catch (err) {
      console.error(err)
      setError('지우지 못했어요. 다시 시도해주세요.')
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit}>
        <label>
          단어
          <input name="word" value={word} onChange={handleWordChange} required autoComplete="off" placeholder="언짢다" />
        </label>
        <div role="status" className="hint">
          {dict.status === 'loading' && '사전에서 찾는 중…'}
          {dict.status === 'error' && `${dict.message} 뜻을 직접 적어주세요.`}
          {dict.status === 'done' && dict.senses.length === 0 &&
            "사전에 없어요. '언짢은'은 '언짢다'처럼 기본형으로 적거나, 뜻을 직접 적어주세요."}
          {dict.status === 'done' && dict.senses.length > 1 && `뜻이 ${dict.senses.length}개 있어요. 하나를 골라주세요.`}
        </div>
        {dict.status === 'done' && dict.senses.length > 1 && (
          <fieldset>
            <legend>뜻 고르기</legend>
            {dict.senses.map((s) => (
              <label key={s.id}>
                <input type="radio" name="sense" checked={entry.senseId === s.id} onChange={() => setEntry(fromSense(s))} />
                <span>
                  <b>{s.word}{s.supNo && <sup>{s.supNo}</sup>}</b>
                  {s.origin && ` (${s.origin})`} {s.pos && `[${s.pos}] `}{s.meaning}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <label>
          뜻{entry.pos && ` [${entry.pos}]`}
          <textarea name="meaning" rows="2" value={entry.meaning} onChange={handleMeaningChange} required placeholder="단어를 적으면 사전에서 가져와요" />
        </label>
        <details>
          <summary>출처 · 예문 · 주제 (선택)</summary>
          <label>
            어디서 봤나요?
            <input name="source" autoComplete="off" placeholder="책, 영상, 대화…" />
          </label>
          <label>
            예문
            <textarea name="example" rows="2" />
          </label>
          <label>
            주제
            <input name="topic" list="topics" autoComplete="off" placeholder="감정" />
          </label>
          <datalist id="topics">
            {topics.map((t) => <option key={t} value={t} />)}
          </datalist>
        </details>
        {error && <p role="alert">{error}</p>}
        <button type="submit">저장</button>
      </form>

      <section aria-labelledby="list-title">
        <h2 id="list-title">모은 단어{words && ` ${words.length}`}</h2>
        {words?.length === 0 && <p className="empty">아직 없어요. 첫 단어를 모아보세요.</p>}
        <ul>
          {words?.map((w) => (
            <li key={w.id}>
              <div className="row">
                <h3><span role="img" aria-label={`${STAGES[stageOf(w)].name} 단계`}>{STAGES[stageOf(w)].icon}</span> {w.word}</h3>
                <time dateTime={new Date(w.createdAt).toISOString()}>{formatDate(w.createdAt)}</time>
                <button className="quiet" aria-label={`${w.word} 수정`} onClick={() => onEdit(w)}>수정</button>
                <button className="quiet danger" aria-label={`${w.word} 삭제`} onClick={() => handleDelete(w)}>
                  삭제
                </button>
              </div>
              <p>{w.pos && `[${w.pos}] `}{w.meaning}</p>
              {w.example && <p className="example">{w.example}</p>}
              {(w.topic || w.source) && (
                <p className="meta">{[w.topic && `#${w.topic}`, w.source].filter(Boolean).join(' · ')}</p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function fromSense({ id, pos, meaning }) {
  return { meaning, pos, senseId: id }
}

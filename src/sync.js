import { createClient } from '@supabase/supabase-js'
import { db } from './db.js'

const URL = import.meta.env?.VITE_SUPABASE_URL
const KEY = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY
// 값이 없으면 로그인 없이 이 기기에만 저장한다.
// pkce: 로그인하고 #이 아니라 ?code=로 돌아와서, #으로 나눈 탭 주소와 섞이지 않는다.
export const supabase = URL && KEY ? createClient(URL, KEY, { auth: { flowType: 'pkce' } }) : null

// 양쪽에서 더 늦게 고친 쪽이 이긴다. 지운 단어도 deletedAt이 있는 채로 오간다.
export function diff(local, remote) {
  const at = (w) => w.updatedAt ?? w.createdAt
  const mine = new Map(local.map((w) => [w.id, w]))
  const theirs = new Map(remote.map((w) => [w.id, w]))
  return {
    pull: remote.filter((w) => !mine.has(w.id) || at(mine.get(w.id)) < at(w)),
    push: local.filter((w) => !theirs.has(w.id) || at(theirs.get(w.id)) < at(w)),
  }
}

// ponytail: 매번 전부 받아 비교한다. 수천 개가 되면 updated_at 이후 것만 받을 것.
// 이 기기의 표(Dexie)와 서버의 같은 이름 표(Supabase)를 맞춘다.
async function syncTable(name) {
  const { data: rows, error } = await supabase.from(name).select('data')
  if (error) throw error
  const { pull, push } = diff(await db[name].toArray(), rows.map((r) => r.data))
  if (pull.length) await db[name].bulkPut(pull)
  if (push.length) {
    const { error } = await supabase.from(name).upsert(push.map((w) => ({ id: w.id, data: w, updated_at: w.updatedAt ?? w.createdAt })))
    if (error) throw error
  }
}

export async function sync() {
  await syncTable('words')
  await syncTable('diary')
}

// 같은 브라우저에서 다른 사람이 로그인해도 내 단어와 일기가 섞이지 않게, 올린 뒤 이 기기에서 지운다.
export async function signOut() {
  await sync()
  await supabase.auth.signOut()
  await db.words.clear()
  await db.diary.clear()
}

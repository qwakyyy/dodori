import Dexie from 'dexie'

export const db = new Dexie('dodori')

// 인덱스가 필요한 필드만 적는다. 나머지 필드는 addWord 참고.
db.version(1).stores({ words: 'id, createdAt' })
// 일기는 하루에 한 편. date는 이 기기 시간대의 'YYYY-MM-DD'.
db.version(2).stores({ diary: 'id, date' })

export function addWord({ word, pos, meaning, source, example }) {
  const now = Date.now()
  return db.words.add({
    id: crypto.randomUUID(),
    word,
    pos,
    meaning,
    source,
    example,
    myExample: '',
    uses: [], // [{ text, at }] 실제로 써본 기록
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  })
}

export function saveMyExample(id, myExample) {
  return updateWord(id, (w) => { w.myExample = myExample })
}

// ponytail: 기록을 단어 안에 둔다. 동기화를 붙여 두 기기가 같은 단어를 동시에 고치게 되면 별도 테이블로 나눌 것.
// diary: 일기에서 쓴 기록이면 그 일기 id. 같은 일기를 다시 저장해도 기록이 늘지 않게 한다.
export function addUse(id, text, diary) {
  return updateWord(id, (w) => { w.uses = [...(w.uses ?? []), { text, at: Date.now(), ...(diary && { diary }) }] })
}

// 잊혀가던 단어를 떠올려낸 때. 망각 곡선이 여기서 다시 시작한다.
export function addRecall(id) {
  return updateWord(id, (w) => { w.recalls = [...(w.recalls ?? []), Date.now()] })
}

// uses: 써본 기록의 { [at]: 고친 내용 }. 내용을 비운 기록은 지운다.
export function editWord(id, { uses, ...fields }) {
  return updateWord(id, (w) => {
    Object.assign(w, fields)
    w.uses = (w.uses ?? []).map((u) => ({ ...u, text: uses[u.at] ?? u.text })).filter((u) => u.text)
  })
}

async function updateWord(id, change) {
  const count = await db.words.where('id').equals(id).modify((w) => {
    change(w)
    w.updatedAt = Date.now()
  })
  if (!count) throw new Error(`단어를 찾을 수 없음: ${id}`)
}

// 나중에 동기화할 때 다른 기기에도 삭제를 알려야 해서, 지우지 않고 표시만 한다.
export function deleteWord(id) {
  const now = Date.now()
  return db.words.update(id, { deletedAt: now, updatedAt: now })
}

export function listWords() {
  return db.words.orderBy('createdAt').reverse().filter((w) => !w.deletedAt).toArray()
}

export const today = () => new Date().toLocaleDateString('sv-SE') // 'YYYY-MM-DD'

// 그날 일기를 쓰거나 고친다. 저장된 일기를 돌려준다.
export async function saveDiary(date, text) {
  const now = Date.now()
  const old = await db.diary.where('date').equals(date).filter((d) => !d.deletedAt).first()
  const entry = old ? { ...old, text, updatedAt: now } : { id: crypto.randomUUID(), date, text, createdAt: now, updatedAt: now, deletedAt: null }
  await db.diary.put(entry)
  return entry
}

export function listDiary() {
  return db.diary.orderBy('date').reverse().filter((d) => !d.deletedAt).toArray()
}

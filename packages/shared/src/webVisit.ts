const STORAGE_KEY = 'mompik:daily-web-visit';
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

// 브라우저에 날짜별로 새 번호를 저장해, 같은 날 다시 열어도 방문을 한 번만 센다.
export async function getDailyWebVisitKey(): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  function getOrCreate() {
    const prefix = new Date(Date.now() + KST_OFFSET_MS).toISOString().slice(0, 10) + ':';
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved?.startsWith(prefix)) return saved.slice(prefix.length);

    const key = window.crypto.randomUUID();
    window.localStorage.setItem(STORAGE_KEY, prefix + key);
    return key;
  }

  try {
    // 브라우저가 지원하면 여러 탭에서 동시에 첫 방문을 열 때도 같은 번호를 쓴다.
    return window.navigator.locks ? await window.navigator.locks.request(STORAGE_KEY, getOrCreate) : getOrCreate();
  } catch {
    return null;
  }
}

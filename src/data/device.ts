// 端末ごとの id と、新しい記録の id

const DEVICE_KEY = 'doujin-register:v1:device'

export function newId(): string {
  return crypto.randomUUID()
}

/** 端末ごとに1つの id。どの端末で記録したかを残すために使う */
export function getDeviceId(): string {
  try {
    const saved = localStorage.getItem(DEVICE_KEY)
    if (saved) return saved
    const id = newId()
    localStorage.setItem(DEVICE_KEY, id)
    return id
  } catch {
    return 'unknown-device'
  }
}

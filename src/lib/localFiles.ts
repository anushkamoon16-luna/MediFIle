export type LocalFileAttachment = {
  id: string
  name: string
  type: string
  size: number
}

type StoredLocalFile = {
  attachment: LocalFileAttachment
  blob: Blob
}

const databaseName = 'medifile-local-attachments'
const objectStoreName = 'files'

function openDatabase() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('This browser does not support local file storage.'))
  }
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(objectStoreName)) {
        request.result.createObjectStore(objectStoreName, { keyPath: 'attachment.id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open local file storage.'))
  })
}

function transactionCompletion(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('Could not save local file data.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('Local file storage was interrupted.'))
  })
}

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not read local file data.'))
  })
}

function createFileId() {
  const bytes = new Uint8Array(16)
  window.crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function saveLocalFile(file: File): Promise<LocalFileAttachment> {
  const attachment: LocalFileAttachment = {
    id: createFileId(),
    name: file.name,
    type: file.type || 'application/octet-stream',
    size: file.size,
  }
  const database = await openDatabase()
  try {
    const transaction = database.transaction(objectStoreName, 'readwrite')
    const completed = transactionCompletion(transaction)
    transaction.objectStore(objectStoreName).put({ attachment, blob: file } satisfies StoredLocalFile)
    await completed
    return attachment
  } finally {
    database.close()
  }
}

export async function readLocalFile(id: string): Promise<StoredLocalFile | null> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction(objectStoreName, 'readonly')
    const completed = transactionCompletion(transaction)
    const record = await requestResult<StoredLocalFile | undefined>(transaction.objectStore(objectStoreName).get(id))
    await completed
    return record ?? null
  } finally {
    database.close()
  }
}

export async function deleteLocalFile(id: string) {
  const database = await openDatabase()
  try {
    const transaction = database.transaction(objectStoreName, 'readwrite')
    const completed = transactionCompletion(transaction)
    transaction.objectStore(objectStoreName).delete(id)
    await completed
  } finally {
    database.close()
  }
}

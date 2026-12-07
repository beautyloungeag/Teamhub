// Dateianhänge (Kommentare zu Meldungen): Art erkennen, Grösse schreiben, iPhone-Originale lesbar machen.

export type FileKind = 'image' | 'video' | 'pdf' | 'file'
export const MAX_ATTACHMENTS = 6
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024

export function fileKind(type: string, name: string): FileKind {
  const ext = (name.split('.').pop() ?? '').toLowerCase()
  if (type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'avif'].includes(ext)) return 'image'
  if (type.startsWith('video/') || ['mp4', 'mov', 'm4v', 'webm'].includes(ext)) return 'video'
  if (type === 'application/pdf' || ext === 'pdf') return 'pdf'
  return 'file'
}

export function fileSize(bytes: number): string {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`
}

/** Fotos vor dem Hochladen verkleinern (07.12.2026): Handyfotos kamen mit bis zu 9 MB und 6000 px an und wurden
 *  in der App als Titelbild oder Folie angezeigt. Höchstens maxSide Pixel an der langen Seite, JPEG 0,8; PNG mit
 *  Transparenz bleibt PNG. Wird die Datei nicht kleiner oder kann der Browser sie nicht lesen, bleibt sie unverändert. */
export async function shrinkImage(file: File, maxSide = 1600): Promise<File> {
  if (!/^image\/(jpeg|png|webp|hei[cf])$/i.test(file.type) && !/\.(jpe?g|png|webp|hei[cf])$/i.test(file.name)) return file
  if (file.size < 350 * 1024) return file
  try {
    const bmp = await createImageBitmap(file)
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bmp.width * k)); canvas.height = Math.max(1, Math.round(bmp.height * k))
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height); bmp.close()
    let keepPng = false
    if (/png/i.test(file.type)) {
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      for (let i = 3; i < d.length; i += 4) if (d[i] < 255) { keepPng = true; break }
    }
    const type = keepPng ? 'image/png' : 'image/jpeg'
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.8))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + (keepPng ? '.png' : '.jpg'), { type, lastModified: file.lastModified })
  } catch { return file }
}

/** Neue Dateien sind unter ihrem Pfad unveränderlich (Pfad mit Zeitstempel/ID): eine Woche im Zwischenspeicher des Geräts. */
export const UPLOAD_CACHE = '604800'

/** HEIC/HEIF: wo der Browser das Format lesen kann (Safari, iPhone), als JPEG speichern, damit es jedes Gerät anzeigt.
 *  Kann der Browser es nicht lesen, bleibt die Datei unverändert und erscheint als Datei zum Öffnen. */
export async function displayableImage(file: File): Promise<File> {
  if (!/image\/hei[cf]/i.test(file.type) && !/\.hei[cf]$/i.test(file.name)) return file
  try {
    const bmp = await createImageBitmap(file)
    const k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k)
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height); bmp.close()
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!blob) return file
    return new File([blob], file.name.replace(/\.hei[cf]$/i, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified })
  } catch { return file }
}

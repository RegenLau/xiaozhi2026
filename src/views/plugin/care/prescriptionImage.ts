export function prescriptionPhoto(source: HTMLVideoElement | HTMLImageElement) {
  const [w, h] =
    source instanceof HTMLVideoElement
      ? [source.videoWidth, source.videoHeight]
      : [source.naturalWidth, source.naturalHeight]
  if (!w || !h) throw new Error('未读取到有效图像')
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1280 / Math.max(w, h))
  const width = Math.round(w * scale),
    height = Math.round(h * scale)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法生成预览')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0, width, height)
  return canvas.toDataURL('image/jpeg', 0.84)
}

export async function loadPrescriptionImage(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return prescriptionPhoto(image)
}

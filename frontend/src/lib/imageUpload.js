const MAX_EDGE = 1600
const JPEG_QUALITY = 0.72

export async function compressImage(file, fallbackName = 'image') {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.')
  const image = await createImageBitmap(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
  if (!blob) throw new Error('The proof image could not be compressed.')
  return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || fallbackName}.jpg`, { type: 'image/jpeg' })
}

export const compressPaymentProof = (file) => compressImage(file, 'payment-proof')

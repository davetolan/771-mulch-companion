import { generateQRCodeDataURL } from './generateQRCode'

interface BrandedQRCardOptions {
  scoutName: string
  url: string
  troopName?: string
}

const CARD_WIDTH = 640
const CARD_HEIGHT = 800
const QR_SIZE = 360
const QR_Y = 210
const QR_PADDING = 20

const COLORS = {
  blue: '#1e3a8a',
  red: '#dc2626',
  cardBackground: '#f5f5f4',
  footerText: '#334155',
}

/**
 * Renders a QR code into a branded, downloadable PNG card (troop header,
 * "scan to order" callout, and the scout's name) using the Canvas API.
 * Browser-only: relies on `document`/`Image`/`HTMLCanvasElement`.
 */
export async function generateBrandedQRCard({
  scoutName,
  url,
  troopName = '771',
}: BrandedQRCardOptions): Promise<Blob> {
  if (!url || typeof url !== 'string') {
    throw new TypeError('URL must be a non-empty string')
  }
  if (!scoutName || typeof scoutName !== 'string') {
    throw new TypeError('Scout name must be a non-empty string')
  }

  const qrDataUrl = await generateQRCodeDataURL(url)
  const qrImage = await loadImage(qrDataUrl)

  const canvas = document.createElement('canvas')
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  const ctx = canvas.getContext('2d')

  if (!ctx) {
    throw new Error('Canvas is not supported in this browser')
  }

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  // Troop-colored accent bars and border frame
  ctx.fillStyle = COLORS.red
  ctx.fillRect(0, 0, CARD_WIDTH, 10)
  ctx.fillRect(0, CARD_HEIGHT - 10, CARD_WIDTH, 10)
  ctx.strokeStyle = COLORS.blue
  ctx.lineWidth = 6
  ctx.strokeRect(3, 3, CARD_WIDTH - 6, CARD_HEIGHT - 6)

  ctx.textAlign = 'center'
  ctx.fillStyle = COLORS.blue
  ctx.font = 'bold 44px Arial, Helvetica, sans-serif'
  ctx.fillText(`TROOP ${troopName}`, CARD_WIDTH / 2, 90)

  ctx.font = '600 24px Arial, Helvetica, sans-serif'
  ctx.fillText('Mulch Fundraiser', CARD_WIDTH / 2, 128)

  ctx.fillStyle = COLORS.red
  ctx.font = 'bold 28px Arial, Helvetica, sans-serif'
  ctx.fillText('Scan To Order!', CARD_WIDTH / 2, 178)

  const qrX = (CARD_WIDTH - QR_SIZE) / 2

  ctx.fillStyle = COLORS.cardBackground
  ctx.strokeStyle = COLORS.blue
  ctx.lineWidth = 2
  drawRoundedRect(
    ctx,
    qrX - QR_PADDING,
    QR_Y - QR_PADDING,
    QR_SIZE + QR_PADDING * 2,
    QR_SIZE + QR_PADDING * 2,
    16,
  )
  ctx.fill()
  ctx.stroke()

  ctx.drawImage(qrImage, qrX, QR_Y, QR_SIZE, QR_SIZE)

  ctx.fillStyle = COLORS.blue
  ctx.font = 'bold 32px Arial, Helvetica, sans-serif'
  ctx.fillText(`Supporting ${scoutName}`, CARD_WIDTH / 2, QR_Y + QR_SIZE + QR_PADDING + 55)

  ctx.fillStyle = COLORS.footerText
  ctx.font = '500 20px Arial, Helvetica, sans-serif'
  ctx.fillText(
    'Thank you for your support!',
    CARD_WIDTH / 2,
    QR_Y + QR_SIZE + QR_PADDING + 90,
  )

  return canvasToPngBlob(canvas)
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Failed to load QR code image'))
    image.src = src
  })
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob)
      } else {
        reject(new Error('Failed to create QR code image'))
      }
    }, 'image/png')
  })
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + width, y, x + width, y + height, radius)
  ctx.arcTo(x + width, y + height, x, y + height, radius)
  ctx.arcTo(x, y + height, x, y, radius)
  ctx.arcTo(x, y, x + width, y, radius)
  ctx.closePath()
}

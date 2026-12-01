/**
 * WhatsApp needs the international number (country code + number): 8–15 digits once spaces, dashes,
 * brackets and "+" are removed. Same rule as the backend (WhatsAppPhone.normalize).
 */
export function whatsappDigits(phone: string | null | undefined) {
  let digits = (phone ?? '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  return digits.length >= 8 && digits.length <= 15 ? digits : null
}

export const hasWhatsAppNumber = (phone: string | null | undefined) => whatsappDigits(phone) !== null

/**
 * Fallback click-to-chat link (https://wa.me/<number>?text=...). It only opens WhatsApp on this
 * device with the text pre-filled; the user still presses Send there, and LeadFlow sends nothing.
 */
export function whatsappUrl(phone: string | null | undefined, text?: string) {
  const digits = whatsappDigits(phone)
  if (!digits) return null
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

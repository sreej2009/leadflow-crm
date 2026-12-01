/**
 * Builds a WhatsApp click-to-chat link (https://wa.me/<number>?text=...). It opens WhatsApp with the
 * message pre-filled; the user still presses Send. Returns null when there is no usable number.
 * wa.me expects the international number as digits only (country code, no "+", spaces or dashes).
 */
export function whatsappUrl(phone: string | null | undefined, text?: string) {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (digits.length < 8) return null
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

import { money } from './format'

/** Facts a template may use. All come from the lead record; nothing is invented. */
export interface TemplateContext {
  leadName: string
  company: string
  ownerName: string
  value: number | null
}

const first = (name: string) => name.trim().split(/\s+/)[0] || name

/** Lightweight starting points; the user always edits before sending. */
export const WHATSAPP_TEMPLATES: { id: string; label: string; render: (c: TemplateContext) => string }[] = [
  {
    id: 'initial',
    label: 'Initial follow-up',
    render: (c) => `Hi ${first(c.leadName)}, this is ${c.ownerName}. Thanks for your interest in working with us. Would a quick call this week work to understand what ${c.company} needs?`,
  },
  {
    id: 'proposal',
    label: 'Proposal follow-up',
    render: (c) => `Hi ${first(c.leadName)}, just following up on the proposal we shared for ${c.company}. Please let me know if you have any questions. Happy to discuss. — ${c.ownerName}`,
  },
  {
    id: 'meeting',
    label: 'Meeting reminder',
    render: (c) => `Hi ${first(c.leadName)}, a quick reminder about our meeting [day, time]. Looking forward to speaking with you. — ${c.ownerName}`,
  },
  {
    id: 'payment',
    label: 'Payment reminder',
    render: (c) => `Hi ${first(c.leadName)}, a friendly reminder about the payment for ${c.company}${c.value ? ` (${money(c.value)})` : ''}. Please let me know if you need the invoice again. Thank you! — ${c.ownerName}`,
  },
  {
    id: 'thanks',
    label: 'Thank you',
    render: (c) => `Hi ${first(c.leadName)}, thank you for your time and for choosing to work with us. We're excited to get started with ${c.company}. — ${c.ownerName}`,
  },
  {
    id: 'reengage',
    label: 'Re-engagement',
    render: (c) => `Hi ${first(c.leadName)}, it's been a while — hope all is well at ${c.company}. Is now a better time to pick up our conversation? — ${c.ownerName}`,
  },
]

// ============================================================================
// API SERVICE - Legal Booking System
// ============================================================================

const PROJECT_REF = 'wwirpxqkxvglyjhdwgfj'
const FUNCTIONS_URL = `https://${PROJECT_REF}.supabase.co/functions/v1`
const REST_URL = `https://${PROJECT_REF}.supabase.co/rest/v1`

const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3aXJweHFreHZnbHlqaGR3Z2ZqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAyMjU4NzUsImV4cCI6MjA4NTgwMTg3NX0.QlPdHBhT7-oeZxX41SSzt8nnFOdicjnmeYumib19_pU'

// ============================================================================
// TJÄNSTER
// ============================================================================

export interface Service {
  id: string
  name: string
  category: 'question' | 'consultation'
  description: string
  duration_minutes: number | null
  price_cents: number
  is_online: boolean
  is_office: boolean
  response_time: string | null
  features: string[] | null
  is_active: boolean
}

export async function getServices(): Promise<Service[]> {
  const response = await fetch(`${REST_URL}/legal_booking_services?is_active=eq.true&order=sort_order.asc`, {
    headers: {
      'apikey': ANON_KEY,
      'Authorization': `Bearer ${ANON_KEY}`,
    },
  })

  if (!response.ok) {
    throw new Error(`Failed to fetch services: ${response.statusText}`)
  }

  return response.json()
}

export async function getServicesByCategory(category: 'question' | 'consultation'): Promise<Service[]> {
  const response = await fetch(
    `${REST_URL}/legal_booking_services?is_active=eq.true&category=eq.${category}&order=sort_order.asc`,
    {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
      },
    }
  )

  if (!response.ok) {
    throw new Error(`Failed to fetch services: ${response.statusText}`)
  }

  return response.json()
}

export async function getService(serviceId: string): Promise<Service> {
  const response = await fetch(`${REST_URL}/legal_booking_services?id=eq.${serviceId}`, {
    headers: {
      'apikey': ANON_KEY,
      'Authorization': `Bearer ${ANON_KEY}`,
    },
  })

  if (!response.ok) {
    throw new Error(`Failed to fetch service: ${response.statusText}`)
  }

  const data = await response.json()
  if (!data || data.length === 0) {
    throw new Error('Service not found')
  }

  return data[0]
}

// ============================================================================
// BOKNINGAR
// ============================================================================

export interface CreateBookingPayload {
  serviceId: string
  startTime?: string
  customerName: string
  customerEmail: string
  customerPhone: string
  communicationMethod?: 'phone' | 'whatsapp' | 'messenger'
  locationType?: 'online' | 'office'
  questionText?: string
  questionAttachments?: any[]
}

export interface CreateBookingResponse {
  bookingId: string
  status: string
  expiresAt: string
  service: {
    name: string
    price: number
    currency: string
  }
}

export async function createBooking(payload: CreateBookingPayload): Promise<CreateBookingResponse> {
  const response = await fetch(`${FUNCTIONS_URL}/legal_create-booking`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Failed to create booking')
  }

  return response.json()
}

// ============================================================================
// BETALNINGAR
// ============================================================================

export interface CreatePaymentSessionPayload {
  bookingId: string
  paymentMethod: 'stripe' | 'swish' | 'invoice'
}

export interface CreatePaymentSessionResponse {
  url?: string
  sessionId?: string
  success?: boolean
  paymentMethod?: string
  paymentId?: string
  instructions?: string
  amount?: number
  currency?: string
}

export async function createPaymentSession(
  payload: CreatePaymentSessionPayload
): Promise<CreatePaymentSessionResponse> {
  const response = await fetch(`${FUNCTIONS_URL}/legal_create-payment-session`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Failed to create payment session')
  }

  return response.json()
}

// ============================================================================
// TILLGÄNGLIGHET
// ============================================================================

export interface AvailableSlot {
  time: string
  available: boolean
}

export interface AvailabilityResponse {
  date: string
  dayOfWeek: number
  service: {
    id: string
    name: string
    duration: number
  }
  totalSlots: number
  availableSlots: AvailableSlot[]
}

export async function getAvailability(serviceId: string, date: string): Promise<AvailabilityResponse> {
  const response = await fetch(
    `${FUNCTIONS_URL}/legal_availability?serviceId=${serviceId}&date=${date}`,
    {
      method: 'GET',
    }
  )

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Failed to fetch availability')
  }

  return response.json()
}

// ============================================================================
// HELPER FUNKTIONER
// ============================================================================

export function formatPrice(priceCents: number): string {
  return `${(priceCents / 100).toLocaleString('sv-SE')} kr`
}

export function formatDateTime(isoString: string): string {
  return new Date(isoString).toLocaleString('sv-SE', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function isValidPhone(phone: string): boolean {
  return /^(\+46|0)[1-9]\d{8,9}$/.test(phone.replace(/\s/g, ''))
}

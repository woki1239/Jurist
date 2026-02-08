// FIX: Add Supabase edge function types to resolve 'Deno' not found error.
// FIX: Updated Supabase edge function type reference to a stable, versioned URL to resolve Deno runtime type errors.
/// <reference types="https://esm.sh/v135/@supabase/functions-js@2.4.1/src/edge-runtime.d.ts" />

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SERVICE_ROLE_KEY') ?? ''
    )

    const body = await req.json()
    console.log('📦 Creating booking:', body)

    const {
      serviceId,
      startTime,
      customerName,
      customerEmail,
      customerPhone,
      communicationMethod,
      locationType,
      questionText,
      questionAttachments,
    } = body

    if (!serviceId || !customerName || !customerEmail) {
      throw new Error('serviceId, customerName och customerEmail är obligatoriska')
    }

    const { data: service, error: serviceError } = await supabase
      .from('legal_booking_services')
      .select('*')
      .eq('id', serviceId)
      .single()

    if (serviceError || !service) {
      throw new Error('Tjänsten hittades inte')
    }

    console.log('✅ Found service:', service.name)

    const bookingData: any = {
      service_id: serviceId,
      customer_name: customerName,
      customer_email: customerEmail,
      customer_phone: customerPhone,
      status: 'pending',
    }

    if (service.category === 'consultation') {
      if (!startTime) {
        throw new Error('startTime krävs för konsultationer')
      }

      const start = new Date(startTime)
      const end = new Date(start.getTime() + service.duration_minutes * 60000)

      bookingData.start_time = start.toISOString()
      bookingData.end_time = end.toISOString()
      bookingData.communication_method = communicationMethod
      bookingData.location_type = locationType

      if (locationType === 'office') {
        bookingData.office_address = 'Östanvindsvägen 4, 451 61 Uddevalla'
      }

      const { data: existingBookings } = await supabase
        .from('legal_booking_bookings')
        .select('id')
        .eq('status', 'confirmed')
        .or(`start_time.lte.${end.toISOString()},end_time.gte.${start.toISOString()}`)

      if (existingBookings && existingBookings.length > 0) {
        throw new Error('Tiden är redan bokad')
      }

    } else if (service.category === 'question') {
      if (!questionText) {
        throw new Error('questionText krävs för frågor')
      }

      bookingData.question_text = questionText
      bookingData.question_attachments = questionAttachments || null
    }

    const { data: booking, error: bookingError } = await supabase
      .from('legal_booking_bookings')
      .insert(bookingData)
      .select()
      .single()

    if (bookingError) {
      console.error('❌ Error creating booking:', bookingError)
      throw new Error(`Kunde inte skapa bokning: ${bookingError.message}`)
    }

    console.log('✅ Booking created:', booking.id)

    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString()

    return new Response(
      JSON.stringify({
        bookingId: booking.id,
        status: 'pending',
        expiresAt,
        service: {
          name: service.name,
          price: service.price_cents / 100,
          currency: 'SEK',
        },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 201,
      }
    )

  } catch (error) {
    console.error('❌ Error:', error.message)
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    )
  }
})
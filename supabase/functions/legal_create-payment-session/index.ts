// FIX: Add Supabase edge function types to resolve 'Deno' not found error.
// FIX: Updated Supabase edge function type reference to a stable, versioned URL to resolve Deno runtime type errors.
/// <reference types="https://esm.sh/v135/@supabase/functions-js@2.4.1/src/edge-runtime.d.ts" />

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import Stripe from 'https://esm.sh/stripe@13.10.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
})

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SERVICE_ROLE_KEY') ?? ''
)

const APP_URL = 'https://wwirpxqkxvglyjhdwgfj.supabase.co'

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { bookingId, paymentMethod } = await req.json()

    console.log('💳 Creating payment session')
    console.log('📦 Booking ID:', bookingId)
    console.log('💳 Payment method:', paymentMethod)

    if (!bookingId || !paymentMethod) {
      throw new Error('bookingId och paymentMethod är obligatoriska')
    }

    const { data: booking, error: bookingError } = await supabase
      .from('legal_booking_bookings')
      .select(`
        *,
        service:legal_booking_services (
          name,
          price_cents,
          category
        )
      `)
      .eq('id', bookingId)
      .single()

    if (bookingError || !booking) {
      throw new Error('Bokningen hittades inte')
    }

    const service = Array.isArray(booking.service) ? booking.service[0] : booking.service

    console.log('✅ Found booking:', booking.id)
    console.log('✅ Service:', service.name, '- Price:', service.price_cents, 'öre')

    if (paymentMethod === 'stripe') {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        customer_email: booking.customer_email,
        line_items: [
          {
            price_data: {
              currency: 'sek',
              product_data: {
                name: service.name,
                description: service.category === 'consultation' 
                  ? `Konsultation ${booking.start_time ? new Date(booking.start_time).toLocaleString('sv-SE') : ''}` 
                  : 'Juridisk fråga',
              },
              unit_amount: service.price_cents,
            },
            quantity: 1,
          },
        ],
        success_url: `${APP_URL}/booking/success?bookingId=${bookingId}`,
        cancel_url: `${APP_URL}/booking/cancelled?bookingId=${bookingId}`,
        metadata: {
          booking_id: bookingId,
        },
        payment_intent_data: {
          metadata: {
            booking_id: bookingId,
          },
        },
      })

      console.log('✅ Stripe session created:', session.id)
      console.log('🔗 Checkout URL:', session.url)

      return new Response(
        JSON.stringify({ 
          url: session.url,
          sessionId: session.id 
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    else if (paymentMethod === 'swish') {
      await supabase
        .from('legal_booking_bookings')
        .update({ status: 'awaiting_payment' })
        .eq('id', bookingId)

      const { data: payment } = await supabase
        .from('legal_booking_payments')
        .insert({
          booking_id: bookingId,
          provider: 'swish',
          status: 'pending',
          amount_cents: service.price_cents,
        })
        .select()
        .single()

      console.log('✅ Swish payment record created')

      return new Response(
        JSON.stringify({
          success: true,
          paymentMethod: 'swish',
          paymentId: payment.id,
          instructions: 'Använd Swish för att betala. Instruktioner skickas via e-post.',
          amount: service.price_cents / 100,
          currency: 'SEK',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    else if (paymentMethod === 'invoice') {
      await supabase
        .from('legal_booking_bookings')
        .update({ status: 'awaiting_payment' })
        .eq('id', bookingId)

      const { data: payment } = await supabase
        .from('legal_booking_payments')
        .insert({
          booking_id: bookingId,
          provider: 'invoice',
          status: 'pending',
          amount_cents: service.price_cents,
        })
        .select()
        .single()

      console.log('✅ Invoice payment record created')

      return new Response(
        JSON.stringify({
          success: true,
          paymentMethod: 'invoice',
          paymentId: payment.id,
          instructions: 'Faktura skickas via e-post inom 24 timmar.',
          amount: service.price_cents / 100,
          currency: 'SEK',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    else {
      throw new Error(`Ogiltig betalmetod: ${paymentMethod}`)
    }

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
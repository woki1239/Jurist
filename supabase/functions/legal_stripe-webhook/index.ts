// FIX: Add Supabase edge function types to resolve 'Deno' not found error.
// FIX: Updated Supabase edge function type reference to a stable, versioned URL to resolve Deno runtime type errors.
/// <reference types="https://esm.sh/v135/@supabase/functions-js@2.4.1/src/edge-runtime.d.ts" />

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import Stripe from 'https://esm.sh/stripe@13.10.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
})

const STRIPE_WEBHOOK_SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET')

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SERVICE_ROLE_KEY') ?? ''
)

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'stripe-signature, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    console.log('🔔 Webhook received')

    const signature = req.headers.get('stripe-signature')
    if (!signature) {
      console.error('❌ Missing stripe-signature')
      return new Response(
        JSON.stringify({ error: 'Missing signature' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!STRIPE_WEBHOOK_SECRET) {
      console.error('❌ STRIPE_WEBHOOK_SECRET not configured')
      return new Response(
        JSON.stringify({ error: 'Webhook secret not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const body = await req.text()
    let event: Stripe.Event

    try {
      event = stripe.webhooks.constructEvent(body, signature, STRIPE_WEBHOOK_SECRET)
      console.log('✅ Webhook signature verified')
      console.log('📦 Event type:', event.type)
    } catch (err) {
      console.error('❌ Signature verification failed:', err.message)
      return new Response(
        JSON.stringify({ error: 'Invalid signature' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session

      console.log('📦 Session ID:', session.id)
      console.log('📦 Payment Intent:', session.payment_intent)

      let bookingId = session.metadata?.booking_id

      if (!bookingId && session.payment_intent) {
        try {
          const paymentIntent = await stripe.paymentIntents.retrieve(
            session.payment_intent as string
          )
          bookingId = paymentIntent.metadata?.booking_id
          console.log('📦 Found booking_id in payment_intent:', bookingId)
        } catch (err) {
          console.error('⚠️ Could not retrieve payment intent:', err.message)
        }
      }

      if (!bookingId) {
        console.warn('⚠️ No booking_id found - skipping test event')
        return new Response(
          JSON.stringify({ received: true, skipped: true }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      console.log('🎯 Processing booking:', bookingId)

      const { error: bookingError } = await supabase
        .from('legal_booking_bookings')
        .update({ 
          status: 'confirmed',
          confirmed_at: new Date().toISOString()
        })
        .eq('id', bookingId)

      if (bookingError) {
        console.error('❌ Failed to update booking:', bookingError)
        throw new Error(`Failed to update booking: ${bookingError.message}`)
      }

      console.log('✅ Booking confirmed:', bookingId)

      const { error: paymentError } = await supabase
        .from('legal_booking_payments')
        .insert({
          booking_id: bookingId,
          provider: 'stripe',
          status: 'paid',
          amount_cents: session.amount_total || 0,
          provider_reference: session.payment_intent as string || session.id,
          paid_at: new Date().toISOString(),
        })

      if (paymentError) {
        console.error('⚠️ Failed to create payment record:', paymentError)
      } else {
        console.log('✅ Payment record created')
      }

      return new Response(
        JSON.stringify({
          received: true,
          booking_id: bookingId,
          status: 'confirmed',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    console.log(`ℹ️ Unhandled event type: ${event.type}`)
    return new Response(
      JSON.stringify({ received: true, unhandled: event.type }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('❌ Webhook error:', error.message)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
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

    const url = new URL(req.url)
    const serviceId = url.searchParams.get('serviceId')
    const date = url.searchParams.get('date')

    if (!serviceId || !date) {
      throw new Error('serviceId och date är obligatoriska')
    }

    console.log('📅 Checking availability for:', date)
    console.log('🎯 Service:', serviceId)

    const { data: service, error: serviceError } = await supabase
      .from('legal_booking_services')
      .select('*')
      .eq('id', serviceId)
      .single()

    if (serviceError || !service) {
      throw new Error('Tjänsten hittades inte')
    }

    if (service.category !== 'consultation') {
      return new Response(
        JSON.stringify({ 
          availableSlots: [],
          message: 'Denna tjänst kräver inte tidsbokning' 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const requestedDate = new Date(date)
    const dayOfWeek = (requestedDate.getDay() || 7)

    const { data: availability } = await supabase
      .from('legal_booking_availability')
      .select('*')
      .eq('day_of_week', dayOfWeek)
      .eq('is_active', true)

    if (!availability || availability.length === 0) {
      return new Response(
        JSON.stringify({ 
          availableSlots: [],
          message: 'Inga öppettider denna dag' 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const { data: exceptions } = await supabase
      .from('legal_booking_exceptions')
      .select('*')
      .eq('exception_date', date)
      .eq('is_closed', true)

    if (exceptions && exceptions.length > 0) {
      return new Response(
        JSON.stringify({ 
          availableSlots: [],
          message: exceptions[0].reason || 'Stängt denna dag' 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const slots: string[] = []
    
    for (const period of availability) {
      const [startHour, startMin] = period.start_time.split(':').map(Number)
      const [endHour, endMin] = period.end_time.split(':').map(Number)

      let currentTime = startHour * 60 + startMin

      const endTime = endHour * 60 + endMin
      const duration = service.duration_minutes

      while (currentTime + duration <= endTime) {
        const hour = Math.floor(currentTime / 60)
        const min = currentTime % 60
        const timeString = `${hour.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`
        
        slots.push(timeString)
        
        currentTime += duration
      }
    }

    console.log('🕐 Generated slots:', slots.length)

    const startOfDay = new Date(date)
    startOfDay.setHours(0, 0, 0, 0)
    
    const endOfDay = new Date(date)
    endOfDay.setHours(23, 59, 59, 999)

    const { data: existingBookings } = await supabase
      .from('legal_booking_bookings')
      .select('start_time, end_time')
      .eq('status', 'confirmed')
      .gte('start_time', startOfDay.toISOString())
      .lte('start_time', endOfDay.toISOString())

    console.log('📋 Existing bookings:', existingBookings?.length || 0)

    const availableSlots = slots.filter(slot => {
      const [hour, min] = slot.split(':').map(Number)
      const slotStart = new Date(date)
      slotStart.setHours(hour, min, 0, 0)
      
      const slotEnd = new Date(slotStart.getTime() + service.duration_minutes * 60000)

      const isOverlapping = existingBookings?.some(booking => {
        const bookingStart = new Date(booking.start_time)
        const bookingEnd = new Date(booking.end_time)

        return (
          (slotStart >= bookingStart && slotStart < bookingEnd) ||
          (slotEnd > bookingStart && slotEnd <= bookingEnd) ||
          (slotStart <= bookingStart && slotEnd >= bookingEnd)
        )
      })

      return !isOverlapping
    })

    console.log('✅ Available slots:', availableSlots.length)

    return new Response(
      JSON.stringify({
        date,
        dayOfWeek,
        service: {
          id: service.id,
          name: service.name,
          duration: service.duration_minutes,
        },
        totalSlots: slots.length,
        availableSlots: availableSlots.map(time => ({
          time,
          available: true,
        })),
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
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
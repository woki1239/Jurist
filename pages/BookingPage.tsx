import React, { useState, useEffect } from 'react'
import {
  getService,
  getAvailability,
  createBooking,
  createPaymentSession,
  formatPrice,
  isValidEmail,
  isValidPhone,
  Service,
  AvailableSlot,
} from '../services/apiService'

export default function BookingPage() {
  const urlParams = new URLSearchParams(window.location.search)
  const serviceId = urlParams.get('serviceId')

  const [service, setService] = useState<Service | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [step, setStep] = useState(1)

  const [formData, setFormData] = useState({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    questionText: '',
    selectedDate: '',
    selectedTime: '',
    communicationMethod: 'phone' as 'phone' | 'whatsapp' | 'messenger',
    locationType: 'online' as 'online' | 'office',
    paymentMethod: 'stripe' as 'stripe' | 'swish' | 'invoice',
  })

  const [availableSlots, setAvailableSlots] = useState<AvailableSlot[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [bookingId, setBookingId] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)

  useEffect(() => {
    if (serviceId) {
      loadService()
    } else {
      setError('Ingen tjänst vald')
      setLoading(false)
    }
  }, [serviceId])

  const loadService = async () => {
    try {
      setLoading(true)
      const data = await getService(serviceId!)
      setService(data)
      
      if (data.is_online && !data.is_office) {
        setFormData(prev => ({ ...prev, locationType: 'online' }))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte ladda tjänst')
    } finally {
      setLoading(false)
    }
  }

  const loadAvailability = async (date: string) => {
    if (!service) return

    try {
      setLoadingSlots(true)
      const data = await getAvailability(service.id, date)
      setAvailableSlots(data.availableSlots)
    } catch (err) {
      console.error('Failed to load availability:', err)
      setAvailableSlots([])
    } finally {
      setLoadingSlots(false)
    }
  }

  const handleDateChange = (date: string) => {
    setFormData(prev => ({ ...prev, selectedDate: date, selectedTime: '' }))
    loadAvailability(date)
  }

  const validateStep1 = (): boolean => {
    if (!formData.customerName.trim()) {
      alert('Vänligen ange ditt namn')
      return false
    }
    if (!isValidEmail(formData.customerEmail)) {
      alert('Vänligen ange en giltig e-postadress')
      return false
    }
    if (!isValidPhone(formData.customerPhone)) {
      alert('Vänligen ange ett giltigt telefonnummer')
      return false
    }
    if (service?.category === 'question' && !formData.questionText.trim()) {
      alert('Vänligen beskriv din juridiska fråga')
      return false
    }
    return true
  }

  const validateStep2 = (): boolean => {
    if (service?.category === 'consultation') {
      if (!formData.selectedDate || !formData.selectedTime) {
        alert('Vänligen välj datum och tid')
        return false
      }
    }
    return true
  }

  const handleNextStep = () => {
    if (step === 1 && !validateStep1()) return
    if (step === 2 && !validateStep2()) return
    
    if (service?.category === 'question' && step === 1) {
      setStep(3)
    } else {
      setStep(step + 1)
    }
  }

  const handleCreateBooking = async () => {
    try {
      setProcessing(true)
      setError(null)

      const payload: any = {
        serviceId: service!.id,
        customerName: formData.customerName,
        customerEmail: formData.customerEmail,
        customerPhone: formData.customerPhone,
      }

      if (service!.category === 'question') {
        payload.questionText = formData.questionText
      } else {
        const startTime = new Date(`${formData.selectedDate}T${formData.selectedTime}:00`)
        payload.startTime = startTime.toISOString()
        payload.communicationMethod = formData.communicationMethod
        payload.locationType = formData.locationType
      }

      const bookingResponse = await createBooking(payload)
      setBookingId(bookingResponse.bookingId)

      const paymentResponse = await createPaymentSession({
        bookingId: bookingResponse.bookingId,
        paymentMethod: formData.paymentMethod,
      })

      if (formData.paymentMethod === 'stripe' && paymentResponse.url) {
        window.top.location.href = paymentResponse.url
      } else {
        alert(paymentResponse.instructions || 'Betalning registrerad')
        window.location.href = '/booking/pending'
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte skapa bokning')
    } finally {
      setProcessing(false)
    }
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Laddar...</p>
        </div>
      </div>
    )
  }

  if (error && !service) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6">
          <h3 className="text-red-800 font-semibold mb-2">Ett fel uppstod</h3>
          <p className="text-red-600">{error}</p>
        </div>
      </div>
    )
  }

  if (!service) return null

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">{service.name}</h1>
        <div className="flex items-center gap-4 text-gray-600">
          <span className="text-2xl font-bold text-blue-600">
            {formatPrice(service.price_cents)}
          </span>
          {service.duration_minutes && (
            <span>{service.duration_minutes} minuter</span>
          )}
        </div>
      </div>

      {/* Progress Steps */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <StepIndicator number={1} label="Information" active={step === 1} completed={step > 1} />
          {service.category === 'consultation' && (
            <StepIndicator number={2} label="Välj tid" active={step === 2} completed={step > 2} />
          )}
          <StepIndicator 
            number={service.category === 'consultation' ? 3 : 2} 
            label="Betalning" 
            active={step === 3} 
            completed={false} 
          />
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-red-600">{error}</p>
        </div>
      )}

      {/* Step 1: Information */}
      {step === 1 && (
        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Namn *
            </label>
            <input
              type="text"
              value={formData.customerName}
              onChange={e => setFormData(prev => ({ ...prev, customerName: e.target.value }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Ditt fullständiga namn"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              E-post *
            </label>
            <input
              type="email"
              value={formData.customerEmail}
              onChange={e => setFormData(prev => ({ ...prev, customerEmail: e.target.value }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="din@email.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Telefon *
            </label>
            <input
              type="tel"
              value={formData.customerPhone}
              onChange={e => setFormData(prev => ({ ...prev, customerPhone: e.target.value }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="070-123 45 67"
            />
          </div>

          {service.category === 'question' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Din juridiska fråga *
              </label>
              <textarea
                value={formData.questionText}
                onChange={e => setFormData(prev => ({ ...prev, questionText: e.target.value }))}
                rows={6}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Beskriv din situation och fråga så detaljerat som möjligt..."
              />
            </div>
          )}

          <button
            onClick={handleNextStep}
            className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
          >
            Nästa
          </button>
        </div>
      )}

      {/* Step 2: DateTime */}
      {step === 2 && service.category === 'consultation' && (
        <div className="space-y-6">
          {service.is_online && service.is_office && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Var vill du ha konsultationen?
              </label>
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => setFormData(prev => ({ ...prev, locationType: 'online' }))}
                  className={`p-4 rounded-lg border-2 transition ${
                    formData.locationType === 'online'
                      ? 'border-blue-600 bg-blue-50'
                      : 'border-gray-300'
                  }`}
                >
                  Online
                </button>
                <button
                  onClick={() => setFormData(prev => ({ ...prev, locationType: 'office' }))}
                  className={`p-4 rounded-lg border-2 transition ${
                    formData.locationType === 'office'
                      ? 'border-blue-600 bg-blue-50'
                      : 'border-gray-300'
                  }`}
                >
                  På kontoret
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Välj kommunikationsmetod
            </label>
            <div className="grid grid-cols-3 gap-4">
              {['phone', 'whatsapp', 'messenger'].map(method => (
                <button
                  key={method}
                  onClick={() =>
                    setFormData(prev => ({
                      ...prev,
                      communicationMethod: method as any,
                    }))
                  }
                  className={`p-4 rounded-lg border-2 transition capitalize ${
                    formData.communicationMethod === method
                      ? 'border-blue-600 bg-blue-50'
                      : 'border-gray-300'
                  }`}
                >
                  {method === 'phone' ? 'Telefon' : method}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Välj datum
            </label>
            <input
              type="date"
              value={formData.selectedDate}
              onChange={e => handleDateChange(e.target.value)}
              min={new Date().toISOString().split('T')[0]}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {formData.selectedDate && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Välj tid
              </label>
              {loadingSlots ? (
                <p className="text-gray-500">Laddar lediga tider...</p>
              ) : availableSlots.length === 0 ? (
                <p className="text-gray-500">Inga lediga tider detta datum</p>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {availableSlots.map(slot => (
                    <button
                      key={slot.time}
                      onClick={() =>
                        setFormData(prev => ({ ...prev, selectedTime: slot.time }))
                      }
                      disabled={!slot.available}
                      className={`p-3 rounded-lg border transition ${
                        formData.selectedTime === slot.time
                          ? 'border-blue-600 bg-blue-50 font-semibold'
                          : slot.available
                          ? 'border-gray-300 hover:border-blue-400'
                          : 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed'
                      }`}
                    >
                      {slot.time}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex gap-4">
            <button
              onClick={() => setStep(1)}
              className="w-full bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 transition"
            >
              Tillbaka
            </button>
            <button
              onClick={handleNextStep}
              className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
            >
              Nästa
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Payment */}
      {step === 3 && (
        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Välj betalmetod
            </label>
            <div className="space-y-3">
              <button
                onClick={() => setFormData(prev => ({ ...prev, paymentMethod: 'stripe' }))}
                className={`w-full p-4 rounded-lg border-2 transition text-left ${
                  formData.paymentMethod === 'stripe'
                    ? 'border-blue-600 bg-blue-50'
                    : 'border-gray-300'
                }`}
              >
                <div className="font-semibold">Kort (Visa/Mastercard)</div>
                <div className="text-sm text-gray-600">Betala säkert med kort</div>
              </button>

              <button
                onClick={() => setFormData(prev => ({ ...prev, paymentMethod: 'swish' }))}
                className={`w-full p-4 rounded-lg border-2 transition text-left ${
                  formData.paymentMethod === 'swish'
                    ? 'border-blue-600 bg-blue-50'
                    : 'border-gray-300'
                }`}
              >
                <div className="font-semibold">Swish</div>
                <div className="text-sm text-gray-600">Betala med Swish</div>
              </button>

              <button
                onClick={() => setFormData(prev => ({ ...prev, paymentMethod: 'invoice' }))}
                className={`w-full p-4 rounded-lg border-2 transition text-left ${
                  formData.paymentMethod === 'invoice'
                    ? 'border-blue-600 bg-blue-50'
                    : 'border-gray-300'
                }`}
              >
                <div className="font-semibold">Faktura</div>
                <div className="text-sm text-gray-600">Betala via faktura (30 dagar)</div>
              </button>
            </div>
          </div>

          <div className="flex gap-4">
            <button
              onClick={() => setStep(service.category === 'consultation' ? 2 : 1)}
              disabled={processing}
              className="w-full bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 transition disabled:opacity-50"
            >
              Tillbaka
            </button>
            <button
              onClick={handleCreateBooking}
              disabled={processing}
              className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {processing ? 'Behandlar...' : 'Slutför bokning'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function StepIndicator({
  number,
  label,
  active,
  completed,
}: {
  number: number
  label: string
  active: boolean
  completed: boolean
}) {
  return (
    <div className="flex flex-col items-center">
      <div
        className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold mb-2 transition ${
          active
            ? 'bg-blue-600 text-white'
            : completed
            ? 'bg-green-600 text-white'
            : 'bg-gray-200 text-gray-600'
        }`}
      >
        {completed ? '✓' : number}
      </div>
      <span className={`text-sm ${active ? 'text-blue-600 font-semibold' : 'text-gray-600'}`}>
        {label}
      </span>
    </div>
  )
}

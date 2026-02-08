import React, { useState, useEffect } from 'react'
import { getServices, formatPrice, Service } from '../services/apiService'

export default function ServicesPage() {
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'question' | 'consultation'>('all')

  useEffect(() => {
    loadServices()
  }, [])

  const loadServices = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await getServices()
      setServices(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte ladda tjänster')
    } finally {
      setLoading(false)
    }
  }

  const filteredServices = services.filter(service => {
    if (selectedCategory === 'all') return true
    return service.category === selectedCategory
  })

  const questionServices = filteredServices.filter(s => s.category === 'question')
  const consultationServices = filteredServices.filter(s => s.category === 'consultation')

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Laddar tjänster...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6">
          <h3 className="text-red-800 font-semibold mb-2">Ett fel uppstod</h3>
          <p className="text-red-600">{error}</p>
          <button
            onClick={loadServices}
            className="mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
          >
            Försök igen
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">Våra tjänster</h1>
        <p className="text-xl text-gray-600">
          Få professionell juridisk hjälp snabbt och enkelt
        </p>
      </div>

      {/* Filter */}
      <div className="flex justify-center gap-4 mb-12">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-6 py-2 rounded-full transition ${
            selectedCategory === 'all'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          Alla tjänster
        </button>
        <button
          onClick={() => setSelectedCategory('question')}
          className={`px-6 py-2 rounded-full transition ${
            selectedCategory === 'question'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          Ställ en fråga
        </button>
        <button
          onClick={() => setSelectedCategory('consultation')}
          className={`px-6 py-2 rounded-full transition ${
            selectedCategory === 'consultation'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          Boka rådgivning
        </button>
      </div>

      {/* Frågor */}
      {(selectedCategory === 'all' || selectedCategory === 'question') && questionServices.length > 0 && (
        <section className="mb-16">
          <h2 className="text-3xl font-bold text-gray-900 mb-6">Ställ en fråga</h2>
          <p className="text-gray-600 mb-8">
            Få skriftligt svar på din juridiska fråga via e-post
          </p>
          <div className="grid md:grid-cols-3 gap-6">
            {questionServices.map(service => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        </section>
      )}

      {/* Konsultationer */}
      {(selectedCategory === 'all' || selectedCategory === 'consultation') &&
        consultationServices.length > 0 && (
          <section>
            <h2 className="text-3xl font-bold text-gray-900 mb-6">Boka en rådgivning</h2>
            <p className="text-gray-600 mb-8">
              Boka en personlig konsultation online eller på kontoret
            </p>
            <div className="grid md:grid-cols-3 gap-6">
              {consultationServices.map(service => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          </section>
        )}

      {filteredServices.length === 0 && (
        <div className="text-center py-12">
          <p className="text-gray-500 text-lg">Inga tjänster hittades</p>
        </div>
      )}
    </div>
  )
}

function ServiceCard({ service }: { service: Service }) {
  const handleBookNow = () => {
    window.location.href = `/booking?serviceId=${service.id}`
  }

  return (
    <div className="bg-white rounded-lg shadow-lg hover:shadow-xl transition p-6 flex flex-col">
      {/* Header */}
      <div className="mb-4">
        <h3 className="text-xl font-bold text-gray-900 mb-2">{service.name}</h3>
        {service.description && (
          <p className="text-gray-600 text-sm">{service.description}</p>
        )}
      </div>

      {/* Price */}
      <div className="mb-4">
        <div className="text-3xl font-bold text-blue-600">
          {formatPrice(service.price_cents)}
        </div>
        {service.duration_minutes && (
          <div className="text-gray-500 text-sm mt-1">{service.duration_minutes} minuter</div>
        )}
      </div>

      {/* Features */}
      {service.features && service.features.length > 0 && (
        <ul className="mb-6 space-y-2 flex-grow">
          {service.features.map((feature, index) => (
            <li key={index} className="flex items-start text-gray-700">
              <svg
                className="w-5 h-5 text-green-500 mr-2 flex-shrink-0 mt-0.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
              <span className="text-sm">{feature}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Response time */}
      {service.response_time && (
        <div className="mb-4 text-sm text-gray-600">
          <span className="font-semibold">Svarstid:</span> {service.response_time}
        </div>
      )}

      {/* Location badges */}
      {service.category === 'consultation' && (
        <div className="mb-4 flex gap-2">
          {service.is_online && (
            <span className="px-3 py-1 bg-blue-100 text-blue-800 text-xs font-semibold rounded-full">
              Online
            </span>
          )}
          {service.is_office && (
            <span className="px-3 py-1 bg-green-100 text-green-800 text-xs font-semibold rounded-full">
              På kontoret
            </span>
          )}
        </div>
      )}

      {/* CTA Button */}
      <button
        onClick={handleBookNow}
        className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
      >
        {service.category === 'question' ? 'Ställ fråga' : 'Boka tid'}
      </button>
    </div>
  )
}

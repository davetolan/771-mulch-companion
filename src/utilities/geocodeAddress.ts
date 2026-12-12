const CENSUS_GEOCODER_URL =
  'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress'

export type GeocodeResult = {
  lat: number
  lng: number
}

type CensusGeocoderResponse = {
  result?: {
    addressMatches?: {
      coordinates?: {
        x?: number
        y?: number
      }
    }[]
  }
}

export type GeocodableAddress = {
  address: string
  address2?: string | null
  city: string
  state?: string | null
  zip: string
}

export function formatOneLineAddress(address: GeocodableAddress): string {
  const line1 = [address.address, address.address2].filter(Boolean).join(' ')

  return [line1, address.city, address.state, address.zip].filter(Boolean).join(', ')
}

// The Census Bureau's free "One Line Address" geocoder: no API key, no billing.
// https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.pdf
export async function geocodeAddress(
  address: GeocodableAddress,
): Promise<GeocodeResult | null> {
  const oneLine = formatOneLineAddress(address)

  const url = new URL(CENSUS_GEOCODER_URL)
  url.searchParams.set('address', oneLine)
  url.searchParams.set('benchmark', 'Public_AR_Current')
  url.searchParams.set('format', 'json')

  const response = await fetch(url, { method: 'GET' })

  if (!response.ok) {
    return null
  }

  const data = (await response.json()) as CensusGeocoderResponse
  const match = data.result?.addressMatches?.[0]
  const x = match?.coordinates?.x
  const y = match?.coordinates?.y

  if (typeof x !== 'number' || typeof y !== 'number') {
    return null
  }

  return { lat: y, lng: x }
}

// Runs geocodeAddress over a list with limited concurrency so we're a polite
// client of the free Census geocoder rather than firing everything at once.
export async function geocodeAddressesWithConcurrency<T>(
  items: T[],
  getAddress: (item: T) => GeocodableAddress,
  onResult: (item: T, result: GeocodeResult | null) => Promise<void> | void,
  concurrency = 5,
): Promise<void> {
  let nextIndex = 0

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex
      nextIndex += 1
      const item = items[currentIndex]

      let result: GeocodeResult | null = null
      try {
        result = await geocodeAddress(getAddress(item))
      } catch {
        result = null
      }

      await onResult(item, result)
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  await Promise.all(workers)
}

import { useCallback, useEffect, useState } from 'react'

export type Status = 'Posted' | 'Matched' | 'In transit' | 'Delivered'

export interface Donation {
  id: string
  text: string
  status: Status
  created_at: string
  items?: { name: string; quantity: number }[]
  city?: string
  area?: string
  availability?: string
  parsed_by?: 'agent' | 'fallback'
  shelter?: { id: string; name: string; type: string; city: string; area: string }
  reason?: string
}

export interface Stats {
  blankets_delivered: number
  donations_matched: number
  shelters_served: number
}

const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  let response: Response
  try {
    response = await fetch(BASE + path, {
      method,
      headers: body && { 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(35_000),
    })
  } catch {
    throw new Error("We can't reach Blanket Run right now. Check your connection and try again.")
  }
  const data = await response.json().catch(() => null)
  if (response.ok && data) return data
  // Only 4xx messages are written for people; 5xx ones come from API Gateway.
  if (response.status < 500 && response.status !== 429 && data?.message) throw new Error(data.message)
  throw new Error(
    response.status === 429
      ? 'Lots of people are using Blanket Run right now. Wait a few seconds and try again.'
      : 'Something went wrong on our side. Try again in a moment.',
  )
}

export const createDonation = (text: string) => request<Donation>('/donations', 'POST', { text })
export const listDonations = () => request<Donation[]>('/donations')
export const getStats = () => request<Stats>('/stats')
export const updateStatus = (id: string, status: Status) =>
  request<Donation>(`/donations/${encodeURIComponent(id)}`, 'PATCH', { status })

/** Loads data now and every 10 seconds while the tab is visible. */
export function useLive<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      setData(await load())
      setError('')
    } catch (e) {
      setError((e as Error).message)
    }
  }, [load])

  useEffect(() => {
    refresh()
    const timer = setInterval(() => document.hidden || refresh(), 10_000)
    return () => clearInterval(timer)
  }, [refresh])

  return { data, error, refresh }
}

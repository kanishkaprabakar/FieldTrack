import axios from 'axios'

export const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:5000'

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000
})

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(value)

export const formatCrores = (value: number) =>
  `₹${(value / 10000000).toFixed(2)} Cr`

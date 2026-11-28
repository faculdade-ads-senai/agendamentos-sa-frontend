import { useCallback } from 'react'
import { getAppointments } from '../api.jsx'
import useResource from '../components/useResource.js'

export default function useHomeAppointments(refresh) {
  const load = useCallback(() => getAppointments(), [refresh])
  return useResource(load)
}

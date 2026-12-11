import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { ServiceWorkerProvider, useServiceWorker } from './ServiceWorkerContext'

const registration = vi.hoisted(() => ({
  needRefresh: false,
  updateServiceWorker: vi.fn(() => Promise.resolve()),
}))
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [registration.needRefresh],
    updateServiceWorker: registration.updateServiceWorker,
  }),
}))

afterEach(() => {
  registration.needRefresh = false
  registration.updateServiceWorker.mockClear()
  vi.restoreAllMocks()
})

function UpdateButton() {
  const { needRefresh, updateServiceWorker } = useServiceWorker()
  return needRefresh && <button onClick={updateServiceWorker}>Update</button>
}

it('offers the update when the service worker is waiting', () => {
  const view = render(
    <ServiceWorkerProvider>
      <UpdateButton />
    </ServiceWorkerProvider>
  )
  expect(screen.queryByRole('button')).toBeNull()

  registration.needRefresh = true
  view.rerender(
    <ServiceWorkerProvider>
      <UpdateButton />
    </ServiceWorkerProvider>
  )
  fireEvent.click(screen.getByRole('button', { name: 'Update' }))
  expect(registration.updateServiceWorker).toHaveBeenCalledWith(true)
})

it('handles a failed update request', async () => {
  const error = new Error('worker registration unavailable')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  registration.needRefresh = true
  registration.updateServiceWorker.mockRejectedValueOnce(error)
  render(
    <ServiceWorkerProvider>
      <UpdateButton />
    </ServiceWorkerProvider>
  )

  fireEvent.click(screen.getByRole('button', { name: 'Update' }))
  await vi.waitFor(() =>
    expect(log).toHaveBeenCalledWith('Failed to update service worker:', error)
  )
})

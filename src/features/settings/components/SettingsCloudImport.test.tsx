import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterAll, expect, it, vi } from 'vitest'

import { SettingsPage } from './SettingsPage'

vi.hoisted(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://backup-test.example')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'publishable')
})

vi.mock('@/contexts/ServiceWorkerContext', () => ({
  useServiceWorker: () => ({ needRefresh: false, updateServiceWorker: vi.fn() }),
}))

vi.mock('@/hooks/useLanguage', () => ({
  useLanguage: () => ({ language: 'en', setLanguage: vi.fn(), t: (key: string) => key }),
}))

vi.mock('./CloudBackupSection', async () => {
  const { createPortal } = await import('react-dom')
  return {
    CloudBackupSection: ({
      dangerZone,
      importTarget,
    }: {
      dangerZone?: HTMLDivElement
      importTarget?: HTMLDivElement
    }) => (
      <>
        {dangerZone && createPortal(<span>Cloud deletion available</span>, dangerZone)}
        {importTarget && createPortal(<span>Cloud copies available</span>, importTarget)}
      </>
    ),
  }
})

afterAll(() => vi.unstubAllEnvs())

it('opens both import sources, invokes the local file picker, and closes the dialog', async () => {
  const { container } = render(<SettingsPage />)
  const fileInput = container.querySelector<HTMLInputElement>('input[accept=".json"]')!
  const openFilePicker = vi.spyOn(fileInput, 'click').mockImplementation(() => {})

  expect(await screen.findByText('Cloud deletion available')).toBeVisible()
  expect(screen.queryByText('Cloud copies available')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'importBackup' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(await dialog.findByText('Cloud copies available')).toBeVisible()
  fireEvent.click(dialog.getByRole('button', { name: 'backupImportLocal' }))
  expect(openFilePicker).toHaveBeenCalledOnce()
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

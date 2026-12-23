import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useCloudBackupLanguage } from './translations'

const preferences = vi.hoisted(() => ({ language: 'en' }))

vi.mock('@/hooks/useLanguage', () => ({
  useLanguage: () => ({ language: preferences.language, t: (key: string) => key }),
}))

describe('cloud backup text', () => {
  it.each([
    ['en', 'Sync data'],
    ['ru', 'Синхронизировать'],
  ])('uses the %s cloud labels and delegates shared errors to the app', (language, syncLabel) => {
    preferences.language = language
    const { result } = renderHook(useCloudBackupLanguage)

    expect(result.current.t('cloudBackupSave')).toBe(syncLabel)
    expect(result.current.t('cloudBackupLoading')).toBe('cloudBackupLoading')
    expect(result.current.t('backupSchemaTooNew')).toBe('backupSchemaTooNew')
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isAnalyticsEnabled, posthogOptions } from './analytics'

describe('isAnalyticsEnabled', () => {
  it('is enabled in production with a token and no automation', () => {
    expect(isAnalyticsEnabled({ token: 'phc_token', isProd: true, isAutomated: false })).toBe(true)
  })

  it('is disabled without a token', () => {
    expect(isAnalyticsEnabled({ token: '', isProd: true, isAutomated: false })).toBe(false)
  })

  it('is disabled outside production builds', () => {
    expect(isAnalyticsEnabled({ token: 'phc_token', isProd: false, isAutomated: false })).toBe(
      false
    )
  })

  it('is disabled under browser automation', () => {
    expect(isAnalyticsEnabled({ token: 'phc_token', isProd: true, isAutomated: true })).toBe(false)
  })

  it('is disabled in the test environment by default', () => {
    expect(isAnalyticsEnabled()).toBe(false)
  })
})

describe('posthogOptions', () => {
  it('captures pageviews without recording the app UI or creating person profiles', () => {
    expect(posthogOptions.capture_pageview).toBe(true)
    expect(posthogOptions.autocapture).toBe(false)
    expect(posthogOptions.disable_session_recording).toBe(true)
    expect(posthogOptions.person_profiles).toBe('never')
  })
})

const posthogMock = vi.hoisted(() => ({ init: vi.fn(), capture: vi.fn() }))
vi.mock('posthog-js/dist/module.slim.no-external', () => ({ default: posthogMock }))

describe('initAnalytics', () => {
  beforeEach(() => {
    vi.resetModules()
    posthogMock.init.mockClear()
    posthogMock.capture.mockClear()
    vi.stubEnv('VITE_POSTHOG_PROJECT_TOKEN', 'phc_test')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('does not load PostHog when disabled', async () => {
    const analytics = await import('./analytics')
    await analytics.initAnalytics(false)
    expect(posthogMock.init).not.toHaveBeenCalled()
  })

  it('initialises PostHog with privacy options and flushes queued events', async () => {
    const analytics = await import('./analytics')
    analytics.trackEvent('account_created', { a: 1 })
    await analytics.initAnalytics(true)

    expect(posthogMock.init).toHaveBeenCalledWith('phc_test', analytics.posthogOptions)
    expect(posthogMock.capture).toHaveBeenCalledWith('account_created', { a: 1 })

    analytics.trackEvent('category_created')
    expect(posthogMock.capture).toHaveBeenCalledWith('category_created', undefined)
  })

  it('tracks view changes from the store', async () => {
    const analytics = await import('./analytics')
    const { useAppStore } = await import('@/store/useAppStore')
    await analytics.initAnalytics(true)

    useAppStore.getState().setActiveView('loans')
    expect(posthogMock.capture).toHaveBeenCalledWith('view_changed', { view: 'loans' })
  })
})

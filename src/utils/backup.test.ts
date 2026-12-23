import { describe, it, expect } from 'vitest'

import {
  BackupVersionError,
  buildBackupData,
  formatBackupVersionError,
  parseBackupData,
} from './backup'

import type {
  Account,
  IncomeSource,
  Category,
  Transaction,
  Loan,
  CustomCurrency,
  AppVisit,
} from '@/database/types'

// Simulates what an exported backup looks like after being written to a
// file and read back: Dates become ISO strings, unlike structuredClone.
function throughJsonFile(data: unknown): unknown {
  const text = JSON.stringify(data)
  return JSON.parse(text)
}

function formatVersion(key: string) {
  return `${key} {found}/{supported}`
}

const account: Account = {
  id: 7,
  name: 'Wallet',
  type: 'cash',
  currency: 'USD',
  balance: 100,
  color: '#000',
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
}

const incomeSource: IncomeSource = {
  id: 3,
  name: 'Salary',
  currency: 'USD',
  color: '#111',
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
}

const category: Category = {
  id: 12,
  name: 'Groceries',
  color: '#222',
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
}

// id deliberately has a gap relative to accounts/categories/incomeSources
// above, mirroring what happens after any prior delete in the app.
const transaction: Transaction = {
  id: 40,
  type: 'income',
  amount: 500,
  currency: 'USD',
  date: new Date('2026-01-02'),
  accountId: 7,
  incomeSourceId: 3,
  createdAt: new Date('2026-01-02'),
  updatedAt: new Date('2026-01-02'),
}

const loan: Loan = {
  id: 5,
  type: 'given',
  personName: 'Alex',
  amount: 200,
  currency: 'USD',
  paidAmount: 0,
  status: 'active',
  accountId: 7,
  createdAt: new Date('2026-01-03'),
  updatedAt: new Date('2026-01-03'),
}

const customCurrency: CustomCurrency = {
  id: 2,
  code: 'XAU',
  name: 'Gold',
  symbol: 'Au',
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
}

const appVisit: AppVisit = {
  id: 1,
  date: '2026-01-01',
  createdAt: new Date('2026-01-01'),
}

const fullBackup = {
  accounts: [account],
  incomeSources: [incomeSource],
  categories: [category],
  transactions: [transaction],
  loans: [loan],
  customCurrencies: [customCurrency],
  appVisits: [appVisit],
}

describe('backup utilities', () => {
  describe('buildBackupData', () => {
    it('includes version, exportedAt and all entity arrays including customCurrencies', () => {
      const data = buildBackupData(fullBackup)
      expect(data.version).toBe(1)
      expect(typeof data.exportedAt).toBe('string')
      expect(data.accounts).toEqual([account])
      expect(data.customCurrencies).toEqual([customCurrency])
      expect(data.appVisits).toEqual([appVisit])
    })
  })

  describe('parseBackupData', () => {
    it('throws on invalid input missing required fields', () => {
      expect(() => parseBackupData({})).toThrow('Invalid backup file format')
      expect(() => parseBackupData()).toThrow('Invalid backup file format')
      expect(() => parseBackupData({ version: 1, accounts: [] })).toThrow(
        'Invalid backup file format'
      )
    })

    it('rejects malformed entries before attempting to hydrate dates', () => {
      expect(() =>
        parseBackupData(JSON.parse('{"version":1,"accounts":[null],"transactions":[]}'), 4)
      ).toThrow('Invalid backup file format')
      expect(() =>
        parseBackupData({ version: 1, accounts: [], transactions: [], loans: {} }, 4)
      ).toThrow('Invalid backup file format')
    })

    it('restores legacy and earlier schema exports with the same record links', () => {
      for (const backup of [fullBackup, { ...fullBackup, schemaVersion: 2 }]) {
        const exported = buildBackupData(backup)
        const restored = parseBackupData(throughJsonFile(exported), 4)
        expect(restored.accounts[0].id).toBe(7)
        expect(restored.transactions[0].accountId).toBe(7)
        expect(restored.loans[0].accountId).toBe(7)
      }
    })

    it('includes the schema version while keeping the existing JSON format version', () => {
      expect(buildBackupData({ ...fullBackup, schemaVersion: 4 })).toMatchObject({
        version: 1,
        schemaVersion: 4,
      })
    })

    it('rejects unknown formats and newer database schemas', () => {
      const current = buildBackupData({ ...fullBackup, schemaVersion: 4 })
      expect(() => parseBackupData({ version: 2, entries: fullBackup }, 4)).toThrow(
        new BackupVersionError('format', 2, 1)
      )
      expect(() => parseBackupData({ ...current, schemaVersion: 5 }, 4)).toThrow(
        new BackupVersionError('schema', 5, 4)
      )
      expect(() => parseBackupData({ ...current, schemaVersion: '4' }, 4)).toThrow(
        'Invalid backup file format'
      )
    })

    it('formats compatibility errors with both versions', () => {
      expect(formatBackupVersionError(new BackupVersionError('schema', 5, 4), formatVersion)).toBe(
        'backupSchemaTooNew 5/4'
      )
      expect(formatBackupVersionError(new BackupVersionError('format', 2, 1), formatVersion)).toBe(
        'backupFormatUnsupported 2/1'
      )
    })

    it('round-trips a full export/import cycle preserving ids and foreign keys', () => {
      const exported = buildBackupData(fullBackup)
      const json = throughJsonFile(exported)
      const parsed = parseBackupData(json)

      // IDs must be preserved, not regenerated, otherwise transaction /
      // loan foreign keys would point at the wrong records after import.
      expect(parsed.accounts[0].id).toBe(account.id)
      expect(parsed.transactions[0].id).toBe(transaction.id)
      expect(parsed.transactions[0].accountId).toBe(account.id)
      expect(parsed.transactions[0].incomeSourceId).toBe(incomeSource.id)
      expect(parsed.loans[0].accountId).toBe(account.id)
      expect(parsed.customCurrencies[0].id).toBe(customCurrency.id)
      expect(parsed.appVisits[0].date).toBe(appVisit.date)
    })

    it('converts date strings back into Date instances', () => {
      const exported = buildBackupData(fullBackup)
      const json = throughJsonFile(exported)
      const parsed = parseBackupData(json)

      expect(parsed.accounts[0].createdAt).toBeInstanceOf(Date)
      expect(parsed.transactions[0].date).toBeInstanceOf(Date)
      expect(parsed.transactions[0].date.getTime()).toBe(transaction.date.getTime())
    })

    it('handles an older backup file with no customCurrencies or appVisits field', () => {
      const legacy = {
        version: 1,
        exportedAt: new Date().toISOString(),
        accounts: [account],
        incomeSources: [incomeSource],
        categories: [category],
        transactions: [transaction],
        loans: [loan],
      }
      const parsed = parseBackupData(throughJsonFile(legacy))
      expect(parsed.customCurrencies).toEqual([])
      expect(parsed.appVisits).toEqual([])
    })

    it('handles a loan with no dueDate without throwing', () => {
      const loanWithoutDueDate = { ...loan, dueDate: undefined }
      const data = buildBackupData({ ...fullBackup, loans: [loanWithoutDueDate] })
      const parsed = parseBackupData(throughJsonFile(data))
      expect(parsed.loans[0].dueDate).toBeUndefined()
    })
  })
})

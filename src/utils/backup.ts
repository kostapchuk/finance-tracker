import type {
  Account,
  IncomeSource,
  Category,
  Transaction,
  Loan,
  CustomCurrency,
  AppVisit,
} from '@/database/types'

const backupFormatVersion = 1

export interface BackupData {
  version: number
  schemaVersion?: number
  exportedAt: string
  accounts: Account[]
  incomeSources: IncomeSource[]
  categories: Category[]
  transactions: Transaction[]
  loans: Loan[]
  customCurrencies: CustomCurrency[]
  appVisits: AppVisit[]
}

export interface ParsedBackupData {
  accounts: Account[]
  incomeSources: IncomeSource[]
  categories: Category[]
  transactions: Transaction[]
  loans: Loan[]
  customCurrencies: CustomCurrency[]
  appVisits: AppVisit[]
}

export function buildBackupData(data: {
  schemaVersion?: number
  accounts: Account[]
  incomeSources: IncomeSource[]
  categories: Category[]
  transactions: Transaction[]
  loans: Loan[]
  customCurrencies: CustomCurrency[]
  appVisits: AppVisit[]
}): BackupData {
  return {
    version: backupFormatVersion,
    exportedAt: new Date().toISOString(),
    ...data,
  }
}

export class BackupVersionError extends Error {
  readonly kind: 'format' | 'schema'
  readonly found: number
  readonly supported: number

  constructor(kind: 'format' | 'schema', found: number, supported: number) {
    super('Unsupported backup version')
    this.name = 'BackupVersionError'
    this.kind = kind
    this.found = found
    this.supported = supported
  }
}

export function formatBackupVersionError(
  error: unknown,
  translate: (key: 'backupFormatUnsupported' | 'backupSchemaTooNew') => string
) {
  if (!(error instanceof BackupVersionError)) return
  return translate(error.kind === 'format' ? 'backupFormatUnsupported' : 'backupSchemaTooNew')
    .replace('{found}', String(error.found))
    .replace('{supported}', String(error.supported))
}

/**
 * Parses a backup file into entity arrays ready for bulkAdd.
 *
 * IDs from the file are intentionally kept as-is: transactions/loans
 * reference accounts/categories/incomeSources/loans by numeric id, and the
 * caller is expected to clear the destination tables before re-inserting
 * these records. Regenerating ids here would silently break those
 * references whenever the original id sequence has gaps (e.g. after any
 * prior delete).
 */
export function parseBackupData(raw?: unknown, supportedSchemaVersion?: number): ParsedBackupData {
  const data = raw as Record<string, unknown> | undefined
  if (
    !data ||
    typeof data !== 'object' ||
    typeof data.version !== 'number' ||
    !Number.isSafeInteger(data.version) ||
    data.version < 1
  ) {
    throw new TypeError('Invalid backup file format')
  }

  if (data.version !== backupFormatVersion) {
    throw new BackupVersionError('format', data.version, backupFormatVersion)
  }

  const schemaVersion = data.schemaVersion
  if (schemaVersion !== undefined) {
    if (
      typeof schemaVersion !== 'number' ||
      !Number.isFinite(schemaVersion) ||
      schemaVersion <= 0
    ) {
      throw new TypeError('Invalid backup file format')
    }
    if (supportedSchemaVersion !== undefined && schemaVersion > supportedSchemaVersion) {
      throw new BackupVersionError('schema', schemaVersion, supportedSchemaVersion)
    }
  }

  if (!Array.isArray(data.accounts) || !Array.isArray(data.transactions)) {
    throw new TypeError('Invalid backup file format')
  }

  const withDates = <T>(items: unknown, dateFields: (keyof T & string)[]): T[] => {
    const records: unknown = items ?? []
    if (!Array.isArray(records)) throw new TypeError('Invalid backup file format')

    return records.map((item: unknown) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new TypeError('Invalid backup file format')
      }
      const result = { ...item } as Record<string, unknown>
      for (const field of dateFields) {
        if (result[field]) result[field] = new Date(result[field] as string)
      }
      return result as T
    })
  }

  return {
    accounts: withDates<Account>(data.accounts, ['createdAt', 'updatedAt']),
    incomeSources: withDates<IncomeSource>(data.incomeSources, ['createdAt', 'updatedAt']),
    categories: withDates<Category>(data.categories, ['createdAt', 'updatedAt']),
    transactions: withDates<Transaction>(data.transactions, ['date', 'createdAt', 'updatedAt']),
    loans: withDates<Loan>(data.loans, ['dueDate', 'createdAt', 'updatedAt']),
    customCurrencies: withDates<CustomCurrency>(data.customCurrencies, ['createdAt', 'updatedAt']),
    appVisits: withDates<AppVisit>(data.appVisits, ['createdAt']),
  }
}

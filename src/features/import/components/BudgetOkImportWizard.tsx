import { Pause } from 'lucide-react'
import { useState, useCallback } from 'react'

import type { ImportWizardStep, ParsedImportData, ImportResult } from '../types'
import { parseBudgetOkCSV } from '../utils/csvParser'
import { executeImport } from '../utils/importExecutor'

import { ImportAccountMapping } from './ImportAccountMapping'
import { ImportCategoryMapping } from './ImportCategoryMapping'
import { ImportConfirmation } from './ImportConfirmation'
import { ImportDataPreview } from './ImportDataPreview'
import { ImportFileUpload } from './ImportFileUpload'
import { ImportIncomeSourceMapping } from './ImportIncomeSourceMapping'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useLanguage } from '@/hooks/useLanguage'
import { useResetOnChange } from '@/hooks/useResetOnChange'
import { useAppStore } from '@/store/useAppStore'

interface BudgetOkImportWizardProps {
  open: boolean
  onClose: () => void
  onPause: () => void
  // Persisted state from parent
  savedState: SavedImportState | undefined
  onStateChange: (state?: SavedImportState) => void
}

export interface SavedImportState {
  step: ImportWizardStep
  file: File | undefined
  fileName: string
  parsedData: ParsedImportData | undefined
  accountMapping: Map<string, number>
  categoryMapping: Map<string, number>
  incomeSourceMapping: Map<string, number>
}

export function BudgetOkImportWizard({
  open,
  onClose,
  onPause,
  savedState,
  onStateChange,
}: BudgetOkImportWizardProps) {
  const { t } = useLanguage()
  const { accounts, categories, incomeSources, loadAllData } = useAppStore()

  // Wizard state - initialize from saved state if available
  const [step, setStep] = useState<ImportWizardStep>(savedState?.step ?? 1)
  const [file, setFile] = useState<File | undefined>(savedState?.file)
  const [fileName, setFileName] = useState<string>(savedState?.fileName ?? '')
  const [fileError, setFileError] = useState<string>()
  const [parsedData, setParsedData] = useState<ParsedImportData | undefined>(savedState?.parsedData)
  const [accountMapping, setAccountMapping] = useState<Map<string, number>>(
    savedState?.accountMapping ?? new Map()
  )
  const [categoryMapping, setCategoryMapping] = useState<Map<string, number>>(
    savedState?.categoryMapping ?? new Map()
  )
  const [incomeSourceMapping, setIncomeSourceMapping] = useState<Map<string, number>>(
    savedState?.incomeSourceMapping ?? new Map()
  )
  const [isImporting, setIsImporting] = useState(false)
  const [importResult, setImportResult] = useState<ImportResult>()

  // Restore state when savedState changes (e.g., when resuming)
  useResetOnChange([open, savedState], () => {
    if (savedState && open) {
      setStep(savedState.step)
      setFile(savedState.file)
      setFileName(savedState.fileName)
      setParsedData(savedState.parsedData)
      setAccountMapping(savedState.accountMapping)
      setCategoryMapping(savedState.categoryMapping)
      setIncomeSourceMapping(savedState.incomeSourceMapping)
    }
  })

  // Save state to parent when it changes (for pause/resume)
  const saveCurrentState = useCallback(() => {
    if (step > 1 && parsedData) {
      onStateChange({
        step,
        file,
        fileName,
        parsedData,
        accountMapping,
        categoryMapping,
        incomeSourceMapping,
      })
    }
  }, [
    step,
    file,
    fileName,
    parsedData,
    accountMapping,
    categoryMapping,
    incomeSourceMapping,
    onStateChange,
  ])

  // Handle pause - save state and close
  const handlePause = useCallback(() => {
    saveCurrentState()
    onPause()
  }, [saveCurrentState, onPause])

  // Reset state completely when finishing or canceling
  const handleClose = useCallback(() => {
    setStep(1)
    setFile(undefined)
    setFileName('')
    setFileError(undefined)
    setParsedData(undefined)
    setAccountMapping(new Map())
    setCategoryMapping(new Map())
    setIncomeSourceMapping(new Map())
    setIsImporting(false)
    setImportResult(undefined)
    onStateChange() // Clear saved state
    onClose()
  }, [onClose, onStateChange])

  // Step 1: File selection
  const handleFileSelect = useCallback(
    async (selectedFile: File) => {
      setFile(selectedFile)
      setFileName(selectedFile.name)
      setFileError(undefined)

      try {
        const content = await selectedFile.text()
        const parsed = parseBudgetOkCSV(content)
        setParsedData(parsed)

        // Auto-map accounts with exact name matches
        const autoAccountMap = new Map<string, number>()
        for (const sourceAccount of parsed.uniqueAccounts) {
          const matchingAccount = accounts.find(
            (a) => a.name.toLowerCase() === sourceAccount.name.toLowerCase()
          )
          if (matchingAccount?.id) {
            autoAccountMap.set(sourceAccount.name, matchingAccount.id)
          }
        }
        setAccountMapping(autoAccountMap)

        // Auto-map categories with exact name matches
        const autoCategoryMap = new Map<string, number>()
        for (const budgetOkName of parsed.uniqueCategories) {
          const matchingCategory = categories.find(
            (c) => c.name.toLowerCase() === budgetOkName.toLowerCase()
          )
          if (matchingCategory?.id) {
            autoCategoryMap.set(budgetOkName, matchingCategory.id)
          }
        }
        setCategoryMapping(autoCategoryMap)

        // Auto-map income sources with exact name matches
        const autoIncomeMap = new Map<string, number>()
        for (const budgetOkName of parsed.uniqueIncomeSources) {
          const matchingSource = incomeSources.find(
            (s) => s.name.toLowerCase() === budgetOkName.toLowerCase()
          )
          if (matchingSource?.id) {
            autoIncomeMap.set(budgetOkName, matchingSource.id)
          }
        }
        setIncomeSourceMapping(autoIncomeMap)

        setStep(2)
      } catch (error) {
        setFileError(error instanceof Error ? error.message : 'Failed to parse file')
      }
    },
    [accounts, categories, incomeSources]
  )

  // Account mapping change
  const handleAccountMappingChange = useCallback(
    (budgetOkName: string, accountId: number | undefined) => {
      setAccountMapping((prev) => {
        const next = new Map(prev)
        if (accountId === undefined) {
          next.delete(budgetOkName)
        } else {
          next.set(budgetOkName, accountId)
        }
        return next
      })
    },
    []
  )

  // Category mapping change
  const handleCategoryMappingChange = useCallback(
    (budgetOkName: string, categoryId: number | undefined) => {
      setCategoryMapping((prev) => {
        const next = new Map(prev)
        if (categoryId === undefined) {
          next.delete(budgetOkName)
        } else {
          next.set(budgetOkName, categoryId)
        }
        return next
      })
    },
    []
  )

  // Income source mapping change
  const handleIncomeSourceMappingChange = useCallback(
    (budgetOkName: string, incomeSourceId: number | undefined) => {
      setIncomeSourceMapping((prev) => {
        const next = new Map(prev)
        if (incomeSourceId === undefined) {
          next.delete(budgetOkName)
        } else {
          next.set(budgetOkName, incomeSourceId)
        }
        return next
      })
    },
    []
  )

  // Execute import
  const handleImport = useCallback(async () => {
    if (!parsedData) return

    setIsImporting(true)
    setImportResult(undefined)

    try {
      const result = await executeImport({
        rows: parsedData.rows,
        accountMapping,
        categoryMapping,
        incomeSourceMapping,
        accounts,
      })

      if (result.success) {
        // Refresh all data after successful import
        await loadAllData()
      }
      setImportResult(result)
    } catch (error) {
      setImportResult({
        success: false,
        importedCount: 0,
        error: error instanceof Error ? error.message : 'Import failed',
      })
    } finally {
      setIsImporting(false)
    }
  }, [parsedData, accountMapping, categoryMapping, incomeSourceMapping, accounts, loadAllData])

  // Step titles for progress indicator
  const stepTitles: Record<ImportWizardStep, string> = {
    1: t('importSelectFile'),
    2: t('importPreviewData'),
    3: t('importMapAccounts'),
    4: t('importMapCategories'),
    5: t('importMapIncomeSources'),
    6: t('importConfirm'),
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent variant="sheet" className="max-w-lg">
        {/* Header */}
        <div className="px-4 py-3 border-b">
          <div className="flex items-center gap-3">
            {step > 1 && step < 6 && !isImporting && (
              <Button variant="outline" size="sm" onClick={handlePause}>
                <Pause className="h-3 w-3 mr-1" />
                {t('importPause')}
              </Button>
            )}
            <div>
              <h2 className="font-semibold">{t('importFromBudgetOk')}</h2>
              <p className="text-xs text-muted-foreground">{stepTitles[step]}</p>
            </div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="px-4 py-2">
          <div className="flex gap-1">
            {([1, 2, 3, 4, 5, 6] as ImportWizardStep[]).map((s) => (
              <div
                key={s}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  s <= step ? 'bg-primary' : 'bg-secondary'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Step content */}
        <div className="flex-1 overflow-hidden">
          {step === 1 && (
            <ImportFileUpload
              onFileSelect={(file) => {
                void handleFileSelect(file)
              }}
              error={fileError}
              setError={setFileError}
            />
          )}

          {step === 2 && parsedData && (
            <ImportDataPreview
              data={parsedData}
              fileName={fileName}
              onNext={() => setStep(3)}
              onBack={() => setStep(1)}
            />
          )}

          {step === 3 && parsedData && (
            <ImportAccountMapping
              uniqueAccounts={parsedData.uniqueAccounts}
              accounts={accounts}
              mapping={accountMapping}
              onMappingChange={handleAccountMappingChange}
              onNext={() => setStep(4)}
              onBack={() => setStep(2)}
            />
          )}

          {step === 4 && parsedData && (
            <ImportCategoryMapping
              uniqueCategories={parsedData.uniqueCategories}
              categories={categories}
              mapping={categoryMapping}
              onMappingChange={handleCategoryMappingChange}
              onNext={() => setStep(5)}
              onBack={() => setStep(3)}
            />
          )}

          {step === 5 && parsedData && (
            <ImportIncomeSourceMapping
              uniqueIncomeSources={parsedData.uniqueIncomeSources}
              incomeSources={incomeSources}
              mapping={incomeSourceMapping}
              onMappingChange={handleIncomeSourceMappingChange}
              onNext={() => setStep(6)}
              onBack={() => setStep(4)}
            />
          )}

          {step === 6 && parsedData && (
            <ImportConfirmation
              data={parsedData}
              isImporting={isImporting}
              importResult={importResult}
              onImport={() => {
                void handleImport()
              }}
              onBack={() => setStep(5)}
              onClose={handleClose}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

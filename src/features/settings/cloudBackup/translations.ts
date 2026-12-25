import { useLanguage } from '@/hooks/useLanguage'

const cloudStrings = {
  en: {
    cloudBackupSignInHint: 'Connect Telegram so you can recover your data if you lose this device.',
    cloudBackupPrivacy:
      'We use your Telegram ID to link your account. Your finance data is saved online only when you sync.',
    cloudBackupSignIn: 'Connect',
    cloudBackupSignOut: 'Sign out of Telegram',
    cloudBackupConnecting: 'Connecting…',
    cloudBackupSignInFailed: 'Could not connect Telegram. Try again.',
    cloudBackupTelegramAccount: 'Telegram',
    cloudBackupLinked: 'connected',
    cloudBackupFresh: 'Synced within the last 24 hours',
    cloudBackupUnknown: 'Could not check sync status',
    cloudBackupOlderRestored: 'Earlier copy restored. Sync to save it.',
    cloudBackupStale: 'Sync is over 24 hours old',
    cloudBackupDeviceNotSynced: 'Restore this device through Import JSON',
    cloudBackupSave: 'Sync data',
    backupImportCloud: 'From the cloud',
    backupImportNoCloud: 'No cloud copies yet.',
    cloudBackupSaved: 'Your data is synced. You can recover it with this Telegram account.',
    cloudBackupFailed: 'Could not complete the request. Check your connection and try again.',
    cloudBackupEmpty: 'Not synced yet',
    cloudBackupNothingToSync: 'There is no finance data to sync yet.',
    cloudBackupLastSync: 'Last sync',
    cloudBackupRestore: 'Restore data',
    cloudBackupRestoreChanged: 'A newer sync is available. Review its time and confirm again.',
    cloudBackupRestored: 'Your data has been restored to this device.',
    cloudBackupDelete: 'Delete cloud data',
    cloudBackupDeleteWarning:
      'This permanently deletes your cloud data and app account and ends access to cloud data on all devices. Finance data on this device stays here.',
    cloudBackupDeleteType: 'Type the phrase to confirm',
    cloudBackupDeletePhrase: 'DELETE CLOUD DATA',
    cloudBackupDeleteConfirm: 'Delete permanently',
    cloudBackupDeleted: 'Cloud data and account deleted. Data on this device is still available.',
  },
  ru: {
    cloudBackupSignInHint:
      'Подключите Telegram, чтобы восстановить данные, если потеряете устройство.',
    cloudBackupPrivacy:
      'Для привязки используем Telegram ID. Финансовые данные сохраняются в облаке только по кнопке «Синхронизировать».',
    cloudBackupSignIn: 'Подключить',
    cloudBackupSignOut: 'Выйти из аккаунта Telegram',
    cloudBackupConnecting: 'Подключаем…',
    cloudBackupSignInFailed: 'Не удалось подключить Telegram. Попробуйте ещё раз.',
    cloudBackupTelegramAccount: 'Telegram',
    cloudBackupLinked: 'подключён',
    cloudBackupFresh: 'Копия сохранена за последние сутки',
    cloudBackupUnknown: 'Статус синхронизации недоступен',
    cloudBackupOlderRestored: 'Восстановлена более ранняя копия',
    cloudBackupStale: 'Копия старше суток',
    cloudBackupDeviceNotSynced: 'Восстановите через импорт JSON',
    cloudBackupSave: 'Синхронизировать',
    backupImportCloud: 'Из облака',
    backupImportNoCloud: 'В облаке пока нет копий.',
    cloudBackupSaved: 'Данные синхронизированы. Их можно восстановить через этот аккаунт Telegram.',
    cloudBackupFailed: 'Не удалось выполнить запрос. Проверьте подключение и повторите попытку.',
    cloudBackupEmpty: 'Ещё не синхронизировано',
    cloudBackupNothingToSync: 'Финансовых данных для синхронизации пока нет.',
    cloudBackupLastSync: 'Последняя синхронизация',
    cloudBackupRestore: 'Восстановить данные',
    cloudBackupRestoreChanged: 'Данные в облаке обновились. Проверьте время и подтвердите ещё раз.',
    cloudBackupRestored: 'Данные восстановлены на этом устройстве.',
    cloudBackupDelete: 'Удалить облачные данные',
    cloudBackupDeleteWarning:
      'Облачные данные и аккаунт приложения будут удалены навсегда. Доступ к облачным данным прекратится на всех устройствах. Данные на этом устройстве сохранятся.',
    cloudBackupDeleteType: 'Для подтверждения введите фразу',
    cloudBackupDeletePhrase: 'УДАЛИТЬ ОБЛАЧНЫЕ ДАННЫЕ',
    cloudBackupDeleteConfirm: 'Удалить навсегда',
    cloudBackupDeleted: 'Облачные данные и аккаунт удалены. Данные на этом устройстве сохранены.',
  },
}

type CloudTranslationKey = keyof typeof cloudStrings.en

export function useCloudBackupLanguage() {
  const { language, t } = useLanguage()
  return {
    language,
    t: (
      key:
        | CloudTranslationKey
        | 'cancel'
        | 'processing'
        | 'cloudBackup'
        | 'cloudBackupLoading'
        | 'backupFormatUnsupported'
        | 'backupSchemaTooNew'
    ) =>
      key === 'cancel' ||
      key === 'processing' ||
      key === 'cloudBackup' ||
      key === 'cloudBackupLoading' ||
      key === 'backupFormatUnsupported' ||
      key === 'backupSchemaTooNew'
        ? t(key)
        : cloudStrings[language][key],
  }
}

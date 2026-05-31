
export * from './types'
export { WorkspacePreflightService } from './preflight.service'
export { WorkspaceMigrationService } from './migration.service'
export { WorkspaceCleanupService } from './cleanup.service'
export { WorkspaceLoaderService } from './loader.service'
export { WorkspaceSwitcherService, default as workspaceSwitcher } from './switcher.service'

import preflightService from './preflight.service'
import migrationService from './migration.service'
import cleanupService from './cleanup.service'
import loaderService from './loader.service'
import switcherService from './switcher.service'

export const workspaceServices = {
  preflight: preflightService,
  migration: migrationService,
  cleanup: cleanupService,
  loader: loaderService,
  switcher: switcherService
}

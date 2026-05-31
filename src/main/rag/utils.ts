
import path from 'path'
import { getAppPath } from '../utils'

export const docrepoFilePath = (): string => {
  const userDataPath = getAppPath( 'userData')
  const commandsFilePath = path.join(userDataPath, 'docrepo.json')
  return commandsFilePath
}

export const databasePath = (id: string): string => {
  const userDataPath = getAppPath( 'userData')
  const docRepoFolder = path.join(userDataPath, 'docrepo')
  const databasePath = path.join(docRepoFolder, id)
  return databasePath
}

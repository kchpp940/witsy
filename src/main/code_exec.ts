import fs from 'fs'
import path from 'path'
import { getAppPath } from './utils'

export interface CodeExecutionData {
  schemas: Record<string, any>
}

export const codeExecutionFilePath = (): string => {
  const userDataPath = getAppPath( 'userData')
  return path.join(userDataPath, 'code_exec.json')
}

export const loadCodeExecutionData = (): CodeExecutionData => {
  const filePath = codeExecutionFilePath()

  try {
    const data = fs.readFileSync(filePath, 'utf-8')
    return JSON.parse(data)
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('[code_exec] Error loading code execution data:', error)
    }
    // Return empty data if file doesn't exist
    return { schemas: {} }
  }
}

export const saveCodeExecutionData = (data: CodeExecutionData): void => {
  const filePath = codeExecutionFilePath()

  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8')
  } catch (error) {
    console.error('[code_exec] Error saving code execution data:', error)
    throw error
  }
}

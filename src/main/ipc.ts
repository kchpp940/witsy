


import { app, clipboard, ipcMain, nativeImage, nativeTheme, shell } from 'electron';
import Store from 'electron-store';
import fontList from 'font-list';
import path from 'node:path';
import process from 'node:process';
import { getCachedText } from './utils';

import PromptAnywhere from './automations/anywhere';
import Automation, { AutomationAction } from './automations/automation';
import Commander, { askMeAnythingId, notEditablePrompts } from './automations/commander';
import Dictation from './automations/dictation';
import KeyMonitor from './keymonitor';
import DocumentRepository from './rag/docrepo';
import Embedder from './rag/embedder';
import AutoUpdater from './autoupdate';
import Computer from './computer';
import Mcp from './mcp';
import MemoryManager from './memory';
import MacOSPermissions from './permissions';
import LocalSearch from './search';

import * as IPC from '@/ipc_consts';
import type { RequireAllHandlersRegistered } from '@/ipc_consts';
import type { McpInstallStatus, McpServerWithTools, McpTool } from '@/types/mcp';
import type { SourceType } from '@/types/rag';
import type { anyDict, Command , ComputerAction, History, MainWindowMode, NativeShortcut, OpenSettingsPayload } from '@/types/index';
import type { Configuration } from '@/types/config';
import type { Application, RunCommandParams } from '@/types/automation';
import type { Skill, SkillFileReadResult, SkillHeader, SkillInstallResult, SkillSaveResult, SkillUninstallResult } from '@/types/skills';
import type { PluginTool } from 'multi-llm-ts';
import * as agents from './agents';
import * as agentTracker from './agent_tracker';
import * as pyodide from './pyodide';
import * as backup from './backup';
import * as cliInstaller from './cli_installer';
import * as codeExec from './code_exec';
import * as commands from './commands';
import * as config from './config';
import * as experts from './experts';
import * as file from './file';
import * as google from './google';
import * as history from './history';
import * as i18n from './i18n';
import * as interpreter from './interpreter';
import * as markdown from './markdown';
import * as debug from './network';
import * as ollama from './ollama';
import * as pdf from './pdf';
import * as scratchpadManager from './scratchpad';
import * as shortcuts from './shortcuts';
import * as skills from './skills';
import * as text from './text';
import * as webview from './webview';
import * as window from './window';
import * as sttApple from './stt_apple';
import * as workspace from './workspace';
import { getTranscript } from './youtube';

import { AGENT_API_BASE_PATH } from './agent_webhook';
import { HttpServer } from './http_server';
import { importOpenAI } from './import_oai';
import { importMarkdown } from './import_md';



export const installIpc = (
  store: Store,
  autoUpdater: AutoUpdater,
  docRepo: DocumentRepository,
  memoryManager: MemoryManager,
  mcp: Mcp,
  installMenu: () => void,
  registerShortcuts: () => void,
  quitApp: () => void,
): void => {

  const activeMcpCalls = new Map<string, AbortController>();
  const activeSearches = new Map<string, AbortController>();

  const onHandlers = {
    [IPC.MAIN_WINDOW.UPDATE_MODE]: (event: Electron.IpcMainEvent, mode: MainWindowMode) => {
      window.setMainWindowMode(mode);
      installMenu();
    },
    [IPC.MAIN_WINDOW.SET_CONTEXT_MENU_CONTEXT]: (event: Electron.IpcMainEvent, id: string | null) => {
      window.setMainContextMenuContext(id);
      installMenu();
    },
    [IPC.MAIN_WINDOW.CLOSE]: () => {
      window.mainWindow.close();
    },
    [IPC.MAIN_WINDOW.HIDE_WINDOW_BUTTONS]: () => {
      if (process.platform === 'darwin') {
        window.mainWindow.setWindowButtonVisibility(false);
      }
    },
    [IPC.MAIN_WINDOW.SHOW_WINDOW_BUTTONS]: () => {
      if (process.platform === 'darwin') {
        window.mainWindow.setWindowButtonVisibility(true);
      }
    },
    [IPC.MAIN_WINDOW.MOVE_WINDOW]: (_event: Electron.IpcMainEvent, { deltaX, deltaY }: { deltaX: number; deltaY: number }) => {
      window.moveMainWindowBy(deltaX, deltaY);
    },
    [IPC.APP.GET_VERSION]: (event: Electron.IpcMainEvent) => {
      event.returnValue = app.getVersion();
    },
    [IPC.APP.SHOW_ABOUT]: () => {
      app.showAboutPanel();
    },
    [IPC.UPDATE.CHECK]: () => {
      autoUpdater.check()
    },
    [IPC.UPDATE.IS_AVAILABLE]: (event: Electron.IpcMainEvent) => {
      event.returnValue = autoUpdater.updateAvailable;
    },
    [IPC.UPDATE.APPLY]: () => {
      autoUpdater.install();
    },
    [IPC.APP.SET_APPEARANCE_THEME]: (event: Electron.IpcMainEvent, theme: string) => {
      nativeTheme.themeSource = theme as typeof nativeTheme.themeSource;
      event.returnValue = theme;
    },
    [IPC.APP.GET_HTTP_PORT]: async (event: Electron.IpcMainEvent) => {
      event.returnValue = HttpServer.getInstance().getPort();
    },
    [IPC.DEBUG.SHOW_CONSOLE]: () => {
      window.openDebugWindow();
    },
    [IPC.DEBUG.GET_NETWORK_HISTORY]: (event: Electron.IpcMainEvent) => {
      event.returnValue = debug.getNetworkHistory();
    },
    [IPC.DEBUG.CLEAR_NETWORK_HISTORY]: () => {
      debug.clearNetworkHistory();
    },
    [IPC.DEBUG.OPEN_APP_FOLDER]: (event: Electron.IpcMainEvent, name: Parameters<typeof app.getPath>[0]) => {
      shell.openPath(app.getPath(name))
    },
    [IPC.APP_ROOT.GET_USER_DATA_PATH]: (event: Electron.IpcMainEvent) => {
      event.returnValue = app.getPath('userData');
    },
    [IPC.APP.GET_ASSET_PATH]: (event: Electron.IpcMainEvent, assetPath: string) => {
      const assetsFolder = process.env.DEBUG ? 'assets' : process.resourcesPath;
      event.returnValue = path.join(assetsFolder, assetPath.replace('./assets/', ''));
    },
    [IPC.APP.FONTS_LIST]: async (event: Electron.IpcMainEvent) => {
      event.returnValue = await fontList.getFonts();
    },
    [IPC.STORE.GET_VALUE]: (event: Electron.IpcMainEvent, payload: { key: string; fallback?: any }) => {
      event.returnValue = store.get(payload.key, payload.fallback);
    },
    [IPC.STORE.SET_VALUE]: (event: Electron.IpcMainEvent, payload: { key: string; value: any }) => {
      store.set(payload.key, payload.value);
    },
    [IPC.CLIPBOARD.READ_TEXT]: (event: Electron.IpcMainEvent) => {
      const text = clipboard.readText();
      event.returnValue = text;
    },
    [IPC.CLIPBOARD.WRITE_TEXT]: async (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = await Automation.writeTextToClipboard(payload);
    },
    [IPC.CLIPBOARD.WRITE_IMAGE]: (event: Electron.IpcMainEvent, payload: string) => {
      const image = nativeImage.createFromPath(payload.replace('file://', ''))
      clipboard.writeImage(image);
      event.returnValue = true;
    },
    [IPC.CONFIG.GET_LOCALE_UI]: (event: Electron.IpcMainEvent) => {
      event.returnValue = i18n.getLocaleUI(app);
    },
    [IPC.CONFIG.GET_LOCALE_LLM]: (event: Electron.IpcMainEvent) => {
      event.returnValue = i18n.getLocaleLLM(app);
    },
    [IPC.CONFIG.GET_I18N_MESSAGES]: (event: Electron.IpcMainEvent) => {
      event.returnValue = i18n.getLocaleMessages(app);
    },
    [IPC.CONFIG.LOAD]: (event: Electron.IpcMainEvent) => {
      event.returnValue = JSON.stringify(config.loadSettings(app));
    },
    [IPC.CONFIG.SAVE]: (event: Electron.IpcMainEvent, payload: string) => {
      config.saveSettings(app, JSON.parse(payload) as Configuration);
    },
    [IPC.HISTORY.LOAD]: async (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = JSON.stringify(await history.loadHistory(app, workspaceId));
    },
    [IPC.HISTORY.SAVE]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, history: historyData } = JSON.parse(payload);
      event.returnValue = history.saveHistory(app, workspaceId, historyData as History);
    },
    [IPC.COMMANDS.LOAD]: (event: Electron.IpcMainEvent) => {
      event.returnValue = JSON.stringify(commands.loadCommands(app));
    },
    [IPC.COMMANDS.SAVE]: (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = commands.saveCommands(app, JSON.parse(payload) as Command[]);
    },
    [IPC.COMMANDS.EXPORT]: (event: Electron.IpcMainEvent) => {
      event.returnValue = commands.exportCommands(app);
    },
    [IPC.COMMANDS.IMPORT]: (event: Electron.IpcMainEvent) => {
      event.returnValue = commands.importCommands(app);
    },
    [IPC.COMMANDS.PICKER_CLOSE]: async (_: Electron.IpcMainEvent, sourceApp: Application) => {
      window.closeCommandPicker(sourceApp);
    },
    [IPC.COMMANDS.ASK_ME_ANYTHING_ID]: (event: Electron.IpcMainEvent) => {
      event.returnValue = askMeAnythingId;
    },
    [IPC.COMMANDS.IS_PROMPT_EDITABLE]: (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = !notEditablePrompts.includes(payload);
    },
    [IPC.COMMANDS.RUN]: async (event: Electron.IpcMainEvent, payload: string) => {

      // prepare
      const args: RunCommandParams = JSON.parse(payload);
      await window.closeCommandPicker(args.sourceApp);

      // now run
      const commander = new Commander();
      await commander.execCommand(app, args);

    },
    [IPC.EXPERTS.LOAD]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = JSON.stringify(experts.loadExperts(app, workspaceId));
    },
    [IPC.EXPERTS.SAVE]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, experts: data } = JSON.parse(payload);
      event.returnValue = experts.saveExperts(app, workspaceId, data);
    },
    [IPC.EXPERTS.LOAD_CATEGORIES]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = JSON.stringify(experts.loadCategories(app, workspaceId));
    },
    [IPC.EXPERTS.SAVE_CATEGORIES]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, categories } = JSON.parse(payload);
      event.returnValue = experts.saveCategories(app, workspaceId, categories);
    },
    [IPC.EXPERTS.EXPORT]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = experts.exportExperts(app, workspaceId);
    },
    [IPC.EXPERTS.IMPORT]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = experts.importExperts(app, workspaceId);
    },
    [IPC.BACKUP.EXPORT]: async (event: Electron.IpcMainEvent) => {
      event.returnValue = await backup.exportBackup(app);
    },
    [IPC.BACKUP.IMPORT]: async (event: Electron.IpcMainEvent) => {
      event.returnValue = await backup.importBackup(app, quitApp);
    },
    [IPC.IMPORT.OPENAI]: async (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = await importOpenAI(app, workspaceId);
    },
    [IPC.IMPORT.MARKDOWN]: async (event: Electron.IpcMainEvent) => {
      const chat = await importMarkdown(app);
      event.returnValue = chat || null;
    },
    [IPC.AGENTS.OPEN_FORGE]:  () => {
      //window.openAgentForgeWindow();
    },
    [IPC.AGENTS.LIST]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = JSON.stringify(agents.listAgents(app, workspaceId));
    },
    [IPC.AGENTS.LOAD]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, agentId } = JSON.parse(payload);
      event.returnValue = JSON.stringify(agents.loadAgent(app, workspaceId, agentId));
    },
    [IPC.AGENTS.SAVE]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, agent: agentData } = JSON.parse(payload);
      event.returnValue = agents.saveAgent(app, workspaceId, agentData);
    },
    [IPC.AGENTS.DELETE]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, agentId } = JSON.parse(payload);
      event.returnValue = agents.deleteAgent(app, workspaceId, agentId);
    },
    [IPC.AGENTS.GET_RUNS]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, agentId } = JSON.parse(payload);
      event.returnValue = JSON.stringify(agents.getAgentRuns(app, workspaceId, agentId));
    },
    [IPC.AGENTS.GET_RUN]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, agentId, runId } = JSON.parse(payload);
      event.returnValue = JSON.stringify(agents.getAgentRun(app, workspaceId, agentId, runId));
    },
    [IPC.AGENTS.SAVE_RUN]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, run: runData } = JSON.parse(payload);
      event.returnValue = agents.saveAgentRun(app, workspaceId, runData);
    },
    [IPC.AGENTS.DELETE_RUN]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, agentId, runId } = JSON.parse(payload);
      event.returnValue = agents.deleteAgentRun(app, workspaceId, agentId, runId);
    },
    [IPC.AGENTS.DELETE_RUNS]: (event: Electron.IpcMainEvent, payload: string) => {
      const { workspaceId, agentId } = JSON.parse(payload);
      event.returnValue = agents.deleteAgentRuns(app, workspaceId, agentId);
    },
    [IPC.AGENTS.GET_RUNNING_RUNS]: (event: Electron.IpcMainEvent) => {
      event.returnValue = JSON.stringify(agentTracker.getRunningAgentRuns());
    },
    [IPC.AGENTS.ABORT_RUN]: (event: Electron.IpcMainEvent, payload: string) => {
      const { agentId, runId } = JSON.parse(payload);
      event.returnValue = agentTracker.abortRun(agentId, runId);
    },
    [IPC.AGENTS.GET_API_BASE_PATH]: (event: Electron.IpcMainEvent) => {
      event.returnValue = AGENT_API_BASE_PATH;
    },
    [IPC.WORKSPACE.LIST]: (event: Electron.IpcMainEvent) => {
      event.returnValue = JSON.stringify(workspace.listWorkspaces(app));
    },
    [IPC.WORKSPACE.LOAD]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = JSON.stringify(workspace.loadWorkspace(app, workspaceId));
    },
    [IPC.WORKSPACE.SAVE]: (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = workspace.saveWorkspace(app, JSON.parse(payload));
    },
    [IPC.WORKSPACE.DELETE]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = workspace.deleteWorkspace(app, workspaceId);
    },
    [IPC.SETTINGS.OPEN]: (event: Electron.IpcMainEvent, payload: OpenSettingsPayload) => {
      window.openSettingsWindow(payload);
    },
    [IPC.RUN_AT_LOGIN.GET]: (event: Electron.IpcMainEvent) => {
      event.returnValue = app.getLoginItemSettings();
    },
    [IPC.RUN_AT_LOGIN.SET]: (_: Electron.IpcMainEvent, value: boolean) => {
      if (app.getLoginItemSettings().openAtLogin != value) {
        app.setLoginItemSettings({
          openAtLogin: value,
          openAsHidden: true,
        });
      }
    },
    [IPC.SHORTCUTS.REGISTER]: () => {
      registerShortcuts();
    },
    [IPC.SHORTCUTS.UNREGISTER]: () => {
      shortcuts.unregisterShortcuts();
    },
    [IPC.SHORTCUTS.IS_NATIVE_SUPPORTED]: (event: Electron.IpcMainEvent) => {
      event.returnValue = KeyMonitor.isPlatformSupported();
    },
    [IPC.SHORTCUTS.IS_VALID_NATIVE]: (event: Electron.IpcMainEvent, shortcut: NativeShortcut) => {
      event.returnValue = KeyMonitor.parseNativeShortcut(shortcut) !== null;
    },
    [IPC.APP.FULLSCREEN]: (_: Electron.IpcMainEvent, payload: { window: string; state: boolean }) => {
      const { window: windowName, state } = payload;
      if (windowName === 'main') {
        window.mainWindow.setFullScreen(state);
      } else if (windowName === 'create') {
        window.mainWindow.setFullScreen(state);
      }
    },
    [IPC.FILE.DELETE_FILE]: (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = file.deleteFile(payload);
    },
    [IPC.FILE.PICK_FILE]: (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = file.pickFile(app, JSON.parse(payload));
    },
    [IPC.FILE.PICK_DIRECTORY]: (event: Electron.IpcMainEvent) => {
      event.returnValue = file.pickDirectory(app);
    },
    [IPC.FILE.FIND_PROGRAM]: (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = file.findProgram(app, payload);
    },
    [IPC.FILE.READ_FILE]: (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = file.getFileContents(app, payload);
    },
    [IPC.FILE.READ_ICON]: async (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = await file.getIconContents(app, payload);
    },
    [IPC.FILE.SAVE_FILE]: (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = file.writeFileContents(app, JSON.parse(payload));
    },
    [IPC.FILE.DOWNLOAD]: async (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = await file.downloadFile(app, JSON.parse(payload));
    },
    [IPC.FILE.GET_APP_INFO]: async (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = await file.getAppInfo(app, payload);
    },
    [IPC.FILE.LIST_DIRECTORY]: (event: Electron.IpcMainEvent, dirPath: string, includeHidden: boolean) => {
      try {
        event.returnValue = {
          success: true,
          items: file.listDirectory(app, dirPath, includeHidden)
        }
      } catch (error) {
        console.error('Error while listing directory', error);
        event.returnValue = {
          success: false,
          error: error.message
        }
      }
    },
    [IPC.FILE.FILE_EXISTS]: (event: Electron.IpcMainEvent, filePath: string) => {
      event.returnValue = file.fileExists(app, filePath);
    },
    [IPC.FILE.FILE_STATS]: (event: Electron.IpcMainEvent, filePath: string) => {
      event.returnValue = file.fileStats(app, filePath);
    },
    [IPC.FILE.WRITE_FILE]: (event: Electron.IpcMainEvent, filePath: string, content: string) => {
      event.returnValue = file.writeFile(app, filePath, content);
    },
    [IPC.FILE.NORMALIZE_PATH]: (event: Electron.IpcMainEvent, filePath: string) => {
      event.returnValue = file.normalizePath(app, filePath);
    },
    [IPC.FILE.OPEN_IN_EXPLORER]: (event: Electron.IpcMainEvent, filePath: string) => {
      try {
        ollama.openInFileExplorer(filePath);
        event.returnValue = { success: true };
      } catch (error) {
        event.returnValue = { success: false, error: error.message };
      }
    },
    [IPC.MARKDOWN.RENDER]: (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = markdown.renderMarkdown(payload);
    },
    [IPC.AUTOMATION.GET_TEXT]: (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = getCachedText(payload);
    },
    [IPC.AUTOMATION.INSERT]: async (event: Electron.IpcMainEvent, payload: { text: string; sourceApp: Application }) => {
      const { text, sourceApp } = payload
      event.returnValue = await Automation.automate(text, sourceApp, AutomationAction.INSERT_BELOW);
    },
    [IPC.AUTOMATION.REPLACE]: async (event: Electron.IpcMainEvent, payload: { text: string; sourceApp: Application }) => {
      const { text, sourceApp } = payload
      event.returnValue = await Automation.automate(text, sourceApp, AutomationAction.REPLACE);
    },
    [IPC.CHAT.OPEN]: async (_: Electron.IpcMainEvent, chatId: string) => {
      await window.openMainWindow({ queryParams: { view: 'chat', chatId: chatId } });
    },
    [IPC.ANYWHERE.PROMPT]: async () => {
      await PromptAnywhere.open();
    },
    [IPC.ANYWHERE.CLOSE]: async (_: Electron.IpcMainEvent, sourceApp: Application) => {
      await PromptAnywhere.close(sourceApp);
    },
    [IPC.ANYWHERE.RESIZE]: async (_: Electron.IpcMainEvent, payload: { deltaX: number; deltaY: number }) => {
      await window.resizePromptAnywhere(payload.deltaX, payload.deltaY);
    },
    [IPC.READALOUD.CLOSE_PALETTE]: async (_: Electron.IpcMainEvent, sourceApp: Application) => {
      await window.releaseFocus({ sourceApp });
      await window.closeReadAloudPalette();
    },
    [IPC.DICTATION.CLOSE]: async (_: Electron.IpcMainEvent, payload: { text: string, sourceApp: Application }) => {
      await window.closeDictationWindow(payload.text, payload.sourceApp);
    },
    [IPC.TRANSCRIBE.INSERT]: async (_: Electron.IpcMainEvent, payload: string) => {
      await Dictation.insertTranscription(payload);
    },
    [IPC.DOCREPO.OPEN]: (_: Electron.IpcMainEvent, create?: boolean) => {
      window.openMainWindow({ queryParams: { view: 'docrepos', create: create } });
    },
    [IPC.DOCREPO.LIST]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = JSON.stringify(docRepo.list(workspaceId));
    },
    [IPC.DOCREPO.CONNECT]: async (event: Electron.IpcMainEvent, baseId: string) => {
      try {
        await docRepo.connect(baseId, true);
        event.returnValue = true
      } catch (error) {
        console.error(error);
        event.returnValue = false
      }
    },
    [IPC.DOCREPO.DISCONNECT]: async (event: Electron.IpcMainEvent) => {
      try {
        await docRepo.disconnect();
        event.returnValue = true
      } catch (error) {
        console.error(error);
        event.returnValue = false
      }
    },
    [IPC.DOCREPO.CREATE]: async (event: Electron.IpcMainEvent, payload: { workspaceId: string; title: string; embeddingEngine: string; embeddingModel: string }) => {
      try {
        const { workspaceId, title, embeddingEngine, embeddingModel } = payload;
        event.returnValue = await docRepo.createDocBase(workspaceId, title, embeddingEngine, embeddingModel);
      } catch (error) {
        console.error(error);
        event.returnValue = null
      }
    },
    [IPC.DOCREPO.UPDATE]: async (event: Electron.IpcMainEvent, payload: { baseId: string; title: string; description: string }) => {
      try {
        const { baseId, title, description } = payload;
        await docRepo.updateDocBase(baseId, title, description);
        event.returnValue = true
      } catch (error) {
        console.error(error);
        event.returnValue = false
      }
    },
    [IPC.DOCREPO.DELETE]: async (event: Electron.IpcMainEvent, baseId: string) => {
      try {
        await docRepo.deleteDocBase(baseId);
        event.returnValue = true
      } catch (error) {
        console.error(error);
        event.returnValue = false
      }
    },
    [IPC.DOCREPO.IS_EMBEDDING_AVAILABLE]: async (event: Electron.IpcMainEvent, payload: { engine: string; model: string }) => {
      try {
        const { engine, model } = payload;
        event.returnValue = Embedder.isModelReady(app, engine, model);
      } catch (error) {
        console.error(error);
        event.returnValue = false
      }
    },
    [IPC.DOCREPO.IS_SOURCE_SUPPORTED]: (event: Electron.IpcMainEvent, payload: { type: SourceType; origin: string }) => {
      try {
        const { type, origin } = payload;
        event.returnValue = docRepo.isSourceSupported(type, origin);
      } catch (error) {
        console.error('Error checking if file is supported:', error);
        event.returnValue = false;
      }
    },
    [IPC.MCP.IS_AVAILABLE]: (event: Electron.IpcMainEvent) => {
      event.returnValue = mcp !== null;
    },
    [IPC.MCP.GET_SERVERS]: (event: Electron.IpcMainEvent) => {
      event.returnValue = mcp ? mcp.getServers() : [];
    },
    [IPC.MCP.GET_INSTALL_COMMAND]: (event: Electron.IpcMainEvent, registry: string, server: string) => {
      event.returnValue = mcp ? mcp.getInstallCommand(registry, server, '') : '';
    },
    [IPC.MCP.GET_STATUS]: (event: Electron.IpcMainEvent): void => {
      event.returnValue = mcp ? mcp.getStatus() : null;
    },
    [IPC.MCP.ORIGINAL_TOOL_NAME]: (event: Electron.IpcMainEvent, name: string) => {
      event.returnValue = mcp ? mcp.originalToolName(name) : name;
    },
    [IPC.MCP.CANCEL_TOOL]: (_: Electron.IpcMainEvent, signalId: string) => {
      const controller = activeMcpCalls.get(signalId);
      if (controller) {
        controller.abort();
        activeMcpCalls.delete(signalId);
      }
    },
    [IPC.SCRATCHPAD.CREATE]: (event: Electron.IpcMainEvent, { workspaceId, text }: { workspaceId: string; text: string }) => {
      const uuid = crypto.randomUUID();
      const now = Date.now();
      const scratchpadData = {
        uuid,
        title: 'Untitled',
        contents: { content: text },
        chat: null as any,
        createdAt: now,
        lastModified: now
      };
      scratchpadManager.saveScratchpad(app, workspaceId, scratchpadData);
      event.returnValue = uuid;
    },
    [IPC.SCRATCHPAD.OPEN]: async (_: Electron.IpcMainEvent, { uuid }: { uuid: string }) => {
      // Switch main window to scratchpad mode instead of opening new window
      if (window.mainWindow) {
        window.mainWindow.show();
        window.mainWindow.focus();

        const params: any = {
          view: 'scratchpad',
          scratchpadId: uuid
        };

        window.emitIpcEvent(window.mainWindow, 'query-params', params);
      }
    },
    [IPC.SCRATCHPAD.LIST]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = scratchpadManager.listScratchpads(app, workspaceId);
    },
    [IPC.SCRATCHPAD.LOAD]: (event: Electron.IpcMainEvent, { workspaceId, uuid }: { workspaceId: string; uuid: string }) => {
      event.returnValue = scratchpadManager.loadScratchpad(app, workspaceId, uuid);
    },
    [IPC.SCRATCHPAD.SAVE]: (event: Electron.IpcMainEvent, { workspaceId, data }: { workspaceId: string; data: any }) => {
      event.returnValue = scratchpadManager.saveScratchpad(app, workspaceId, data);
    },
    [IPC.SCRATCHPAD.RENAME]: (event: Electron.IpcMainEvent, { workspaceId, uuid, newTitle }: { workspaceId: string; uuid: string; newTitle: string }) => {
      event.returnValue = scratchpadManager.renameScratchpad(app, workspaceId, uuid, newTitle);
    },
    [IPC.SCRATCHPAD.DELETE]: (event: Electron.IpcMainEvent, { workspaceId, uuid }: { workspaceId: string; uuid: string }) => {
      event.returnValue = scratchpadManager.deleteScratchpad(app, workspaceId, uuid);
    },
    [IPC.SCRATCHPAD.IMPORT]: (event: Electron.IpcMainEvent, { workspaceId, filePath, title }: { workspaceId: string; filePath: string; title: string }) => {
      event.returnValue = scratchpadManager.importScratchpad(app, workspaceId, filePath, title);
    },
    [IPC.COMPUTER.IS_AVAILABLE]: async (event: Electron.IpcMainEvent) => {
      event.returnValue = await Computer.isAvailable();
    },
    [IPC.COMPUTER.GET_SCALED_SCREEN_SIZE]: (event: Electron.IpcMainEvent) => {
      event.returnValue = Computer.getScaledScreenSize();
    },
    [IPC.COMPUTER.GET_SCREEN_NUMBER]: (event: Electron.IpcMainEvent) => {
      event.returnValue = Computer.getScreenNumber();
    },
    [IPC.COMPUTER.GET_SCREENSHOT]: async (event: Electron.IpcMainEvent) => {
      event.returnValue = await Computer.takeScreenshot();
    },
    [IPC.COMPUTER.EXECUTE_ACTION]: async (event: Electron.IpcMainEvent, payload: ComputerAction) => {
      event.returnValue = await Computer.executeAction(payload);
    },
    [IPC.COMPUTER.START]: async () => {
      window.mainWindow?.minimize();
      window.openComputerStatusWindow();
    },
    [IPC.COMPUTER.CLOSE]: async () => {
      window.closeComputerStatusWindow();
      window.mainWindow?.restore();
    },
    [IPC.COMPUTER.STOP]: async () => {
      try {
        if (window.mainWindow) {
          window.emitIpcEvent(window.mainWindow, 'computer-stop');
        }
      } catch { /* empty */ }
    },
    [IPC.COMPUTER.STATUS]: async (_: Electron.IpcMainEvent, payload: any) => {
      try {
        if (window.computerStatusWindow) {
          window.emitIpcEvent(window.computerStatusWindow, 'computer-status', payload);
        }
      } catch { /* empty */ }
    },
    [IPC.MEMORY.RESET]: async () => {
      await memoryManager.reset();
    },
    [IPC.MEMORY.HAS_FACTS]: async (event: Electron.IpcMainEvent) => {
      event.returnValue = await memoryManager.isNotEmpty();
    },
    [IPC.MEMORY.FACTS]: async (event: Electron.IpcMainEvent) => {
      event.returnValue = await memoryManager.list();
    },
    [IPC.MEMORY.STORE]: async (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = await memoryManager.store(payload);
    },
    [IPC.MEMORY.RETRIEVE]: async (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = await memoryManager.query(payload);
    },
    [IPC.MEMORY.DELETE]: async (event: Electron.IpcMainEvent, payload: string) => {
      event.returnValue = await memoryManager.delete(payload);
    },
    [IPC.CODE_EXECUTION.LOAD]: (event: Electron.IpcMainEvent) => {
      event.returnValue = JSON.stringify(codeExec.loadCodeExecutionData(app));
    },
    [IPC.CODE_EXECUTION.SAVE]: (event: Electron.IpcMainEvent, payload: string) => {
      codeExec.saveCodeExecutionData(app, JSON.parse(payload));
    },
    [IPC.SEARCH.CANCEL]: (_: Electron.IpcMainEvent, signalId: string) => {
      const controller = activeSearches.get(signalId);
      if (controller) {
        controller.abort();
        activeSearches.delete(signalId);
      }
    },
    [IPC.SKILLS.DEFAULT_LOCATIONS]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      event.returnValue = skills.defaultSkillLocations(app, workspaceId)
    },
    [IPC.SKILLS.LIST]: (event: Electron.IpcMainEvent, workspaceId: string) => {
      const list: SkillHeader[] = skills.listSkills(app, workspaceId)
      event.returnValue = list
    },
    [IPC.SKILLS.LOAD]: (event: Electron.IpcMainEvent, payload: { workspaceId: string, skillId: string }) => {
      const loaded: Skill | null = skills.loadSkill(app, payload.workspaceId, payload.skillId)
      event.returnValue = loaded
    },
    [IPC.SKILLS.GET_FILE]: (event: Electron.IpcMainEvent, payload: {
      workspaceId: string
      skillId: string
      relativePath: string
      startLine?: number
      endLine?: number
    }) => {
      const result: SkillFileReadResult = skills.getSkillFile(
        app,
        payload.workspaceId,
        payload.skillId,
        payload.relativePath,
        payload.startLine,
        payload.endLine,
      )
      event.returnValue = result
    },
    [IPC.SKILLS.UNINSTALL]: (event: Electron.IpcMainEvent, payload: { workspaceId: string, skillId: string }) => {
      const result: SkillUninstallResult = skills.uninstallSkill(app, payload.workspaceId, payload.skillId)
      event.returnValue = result
    },
    [IPC.SKILLS.CREATE]: (event: Electron.IpcMainEvent, payload: {
      workspaceId: string
      payload: { name: string, description?: string, instructions: string }
    }) => {
      const result: SkillSaveResult = skills.createSkill(app, payload.workspaceId, payload.payload)
      event.returnValue = result
    },
    [IPC.SKILLS.UPDATE]: (event: Electron.IpcMainEvent, payload: {
      workspaceId: string
      skillId: string
      payload: { name: string, description?: string, instructions: string }
    }) => {
      const result: SkillSaveResult = skills.updateSkill(app, payload.workspaceId, payload.skillId, payload.payload)
      event.returnValue = result
    },
    [IPC.STUDIO.START]: () => {
      window.openDesignStudioWindow();
    },
    [IPC.VOICE_MODE.START]: () => {
      window.openRealtimeChatWindow();
    },
  } as const

  const handleHandlers = {
    [IPC.APP.PRINT_TO_PDF]: async (_event: Electron.IpcMainInvokeEvent, payload: { html: string; landscape?: boolean }) => {
      const data = await pdf.printPdfFromHtml(payload);
      return data.toString('base64');
    },
    [IPC.FILE.GET_TEXT_CONTENT]: async (event: Electron.IpcMainInvokeEvent, contents: string, format: string) => {
      return await text.getTextContent(contents, format);
    },
    [IPC.FILE.FIND_FILES]: async (event: Electron.IpcMainInvokeEvent, basePath: string, pattern: string, maxResults: number) => {
      try {
        return await file.findFiles(app, basePath, pattern, maxResults);
      } catch (error) {
        console.error('Error while finding files', error);
        throw error;
      }
    },
    [IPC.INTERPRETER.PYTHON_RUN]: async (event: Electron.IpcMainInvokeEvent, payload: string) => {
      try {
        const result = await interpreter.runPython(payload);
        return { result: result }
      } catch (error) {
        console.log('Error while running python', error);
        return { error: error || 'Unknown error' }
      }
    },
    [IPC.INTERPRETER.PYODIDE_RUN]: async (event: Electron.IpcMainInvokeEvent, payload: string) => {
      return await pyodide.runPythonCode(payload)
    },
    [IPC.INTERPRETER.PYODIDE_DOWNLOAD]: async () => {
      try {
        await pyodide.downloadPyodideRuntime()
        return { success: true }
      } catch (error) {
        return { success: false, error: error.message }
      }
    },
    [IPC.INTERPRETER.PYODIDE_IS_CACHED]: () => {
      return pyodide.isPyodideCached()
    },
    [IPC.INTERPRETER.PYODIDE_CLEAR_CACHE]: async () => {
      return pyodide.clearPyodideCache();
    },
    [IPC.AGENTS.GENERATE_WEBHOOK_TOKEN]: async (_event: Electron.IpcMainInvokeEvent, workspaceId: string, agentId: string) => {
      const { generateWebhookToken } = await import('./agent_utils');
      return generateWebhookToken(app, workspaceId, agentId);
    },
    [IPC.CLI.INSTALL]: async () => {
      return await cliInstaller.retryInstallCLI();
    },
    [IPC.DOCREPO.ADD_DOCUMENT]: async (_event: Electron.IpcMainInvokeEvent, payload: { baseId: string; type: SourceType; origin: string; opts?: any }) => {
      try {
        const { baseId, type, origin, opts } = payload;
        return await docRepo.addDocumentSource(baseId, type, origin, true, opts);
      } catch (error) {
        console.error(error);
        throw error;
      }
    },
    [IPC.DOCREPO.CANCEL_TASK]: async (_event: Electron.IpcMainInvokeEvent, payload: { taskId: string }) => {
      try {
        const { taskId } = payload;
        docRepo.cancelTask(taskId);
      } catch (error) {
        console.error(error);
        throw error;
      }
    },
    [IPC.DOCREPO.REMOVE_DOCUMENT]: async (_event: Electron.IpcMainInvokeEvent, payload: { baseId: string; docId: string }) => {
      try {
        const { baseId, docId } = payload;
        console.log('docrepo-remove-document', baseId, docId);
        await docRepo.removeDocumentSource(baseId, docId);
        return true;
      } catch (error) {
        console.error(error);
        return false;
      }
    },
    [IPC.DOCREPO.QUERY]: async (_event: Electron.IpcMainInvokeEvent, payload: { baseId: string; text: string }) => {
      try {
        const { baseId, text } = payload;
        console.log('docrepo-query', baseId, text);
        const results = await docRepo.query(baseId, text);
        console.log('docrepo-query results returned = ', results.length);
        return results
      } catch (error) {
        console.error(error);
        return []
      }
    },
    [IPC.DOCREPO.GET_CURRENT_QUEUE_ITEM]: async () => {
      return docRepo.getCurrentQueueItem()
    },
    [IPC.DOCREPO.SCAN_FOR_UPDATES]: async (_event: Electron.IpcMainInvokeEvent, payload: { baseId: string; forceWebRescan: boolean }) => {
      const { baseId, forceWebRescan } = payload;
      await docRepo.doScanForUpdates(baseId, forceWebRescan);
    },
    [IPC.MCP.EDIT_SERVER]: async (_event: Electron.IpcMainInvokeEvent, server: string): Promise<boolean> => {
      return mcp ? await mcp.editServer(JSON.parse(server)) : false;
    },
    [IPC.MCP.DELETE_SERVER]: async (_event: Electron.IpcMainInvokeEvent, uuid: string): Promise<boolean> => {
      return await mcp?.deleteServer(uuid) || false;
    },
    [IPC.MCP.INSTALL_SERVER]: async (_event: Electron.IpcMainInvokeEvent, registry: string, server: string, apiKey: string): Promise<McpInstallStatus> => {
      return await mcp?.installServer(registry, server, apiKey) || 'error';
    },
    [IPC.MCP.RELOAD]: async () => {
      await mcp?.reload();
    },
    [IPC.MCP.RESTART_SERVER]: async (_event: Electron.IpcMainInvokeEvent, uuid: string): Promise<boolean> => {
      return mcp ? await mcp.restartServer(uuid) : false;
    },
    [IPC.MCP.GET_ALL_SERVERS_WITH_TOOLS]: async (): Promise<McpServerWithTools[]> => {
      return mcp ? await mcp.getAllServersWithTools() : [];
    },
    [IPC.MCP.GET_SERVER_TOOLS]: async (_event: Electron.IpcMainInvokeEvent, payload: string): Promise<McpTool[]> => {
      return mcp ? await mcp.getServerTools(payload) : [];
    },
    [IPC.MCP.GET_LLM_TOOLS]: async (): Promise<PluginTool[]> => {
      return mcp ? await mcp.getLlmTools() : [];
    },
    [IPC.MCP.CALL_TOOL]: async (_event: Electron.IpcMainInvokeEvent, name: string, parameters: anyDict, signalId?: string) => {
      if (!mcp) return null;

      // Create abort controller if signalId provided
      let abortController: AbortController | undefined;
      if (signalId) {
        abortController = new AbortController();
        activeMcpCalls.set(signalId, abortController);
      }

      try {
        return await mcp.callTool(name, parameters, abortController?.signal);
      } finally {
        // Clean up
        if (signalId) {
          activeMcpCalls.delete(signalId);
        }
      }
    },
    [IPC.MCP.DETECT_OAUTH]: async (_event: Electron.IpcMainInvokeEvent, type: 'http' | 'sse', url: string, headers: Record<string, string>): Promise<any> => {
      return mcp ? await mcp.detectOAuth(type, url, headers) : { requiresOAuth: false };
    },
    [IPC.MCP.START_OAUTH_FLOW]: async (_event: Electron.IpcMainInvokeEvent, type: 'http' | 'sse', url: string, clientMetadata: any, clientCredentials?: { client_id: string; client_secret: string }): Promise<string> => {
      return mcp ? await mcp.startOAuthFlow(type, url, clientMetadata, clientCredentials) : '';
    },
    [IPC.MCP.COMPLETE_OAUTH_FLOW]: async (_event: Electron.IpcMainInvokeEvent, serverUuid: string, authCode: string): Promise<boolean> => {
      return mcp ? await mcp.completeOAuthFlow(serverUuid, authCode) : false;
    },
    [IPC.TRANSCRIBE.APPLE_CLI]: async (_event: Electron.IpcMainInvokeEvent, audioData: ArrayBuffer, options?: sttApple.AppleTranscribeOptions) => {
      // Convert ArrayBuffer to Buffer
      const buffer = Buffer.from(audioData);
      return await sttApple.transcribeWithAppleCLI(buffer, options);
    },
    [IPC.SEARCH.QUERY]: async (_event: Electron.IpcMainInvokeEvent, payload: { query: string; num: number; signalId?: string }) => {

      const { query, num, signalId } = payload;

      // Create abort controller if signalId provided
      let abortController: AbortController | undefined;
      if (signalId) {
        abortController = new AbortController();
        activeSearches.set(signalId, abortController);
      }

      try {
        const localSearch = new LocalSearch();
        const results = await localSearch.search(query, num, false, abortController?.signal);
        return results;
      } catch (error: any) {
        return error;
      } finally {
        if (signalId) {
          activeSearches.delete(signalId);
        }
      }
    },
    [IPC.SEARCH.TEST]: async () => {
      const localSearch = new LocalSearch();
      const result = localSearch.test();
      return result;
    },
    [IPC.SKILLS.INSTALL_FROM_URL]: async (_event: Electron.IpcMainInvokeEvent, payload: { url: string, installPath: string }) => {
      const result: SkillInstallResult = await skills.installSkillFromUrl(app, payload.url, payload.installPath)
      return result
    },
    [IPC.YOUTUBE.GET_TRANSCRIPT]: (_event: Electron.IpcMainInvokeEvent, url: string) => {
      return getTranscript(url);
    },
    [IPC.OLLAMA.DOWNLOAD_START]: async (event: Electron.IpcMainInvokeEvent, targetDirectory: string) => {
      try {
        const downloadId = ollama.startDownload(targetDirectory);
        return { success: true, downloadId };
      } catch (error) {
        return { success: false, error: error.message };
      }
    },
    [IPC.OLLAMA.DOWNLOAD_CANCEL]: async () => {
      const cancelled = ollama.cancelDownload();
      return { success: cancelled };
    },
    [IPC.PERMISSIONS.CHECK_ACCESSIBILITY]: async () => {
      if (process.platform === 'darwin') {
        return await MacOSPermissions.checkAccessibility();
      }
      return true; // Non-macOS platforms don't need these permissions
    },
    [IPC.PERMISSIONS.CHECK_AUTOMATION]: async () => {
      if (process.platform === 'darwin') {
        return await MacOSPermissions.checkAutomation();
      }
      return true; // Non-macOS platforms don't need these permissions
    },
    [IPC.PERMISSIONS.OPEN_ACCESSIBILITY_SETTINGS]: async () => {
      if (process.platform === 'darwin') {
        return await MacOSPermissions.openAccessibilitySettings();
      }
    },
    [IPC.PERMISSIONS.OPEN_AUTOMATION_SETTINGS]: async () => {
      if (process.platform === 'darwin') {
        return await MacOSPermissions.openAutomationSettings();
      }
    },
    [IPC.GOOGLE.DOWNLOAD_MEDIA]: async (event: Electron.IpcMainInvokeEvent, payload: any) => {
      try {
        const { url, mimeType } = payload;
        return await google.downloadMedia(app, url, mimeType);
      } catch (error) {
        console.error('Error downloading Google media:', error);
        return null;
      }
    },
    [IPC.WEBVIEW.SET_LINK_BEHAVIOR]: (_event: Electron.IpcMainInvokeEvent, webviewId: number, isExternal: boolean) => {
      webview.setWebviewLinkBehavior(webviewId, isExternal);
    },
    [IPC.WEBVIEW.SET_SPELL_CHECK]: (_event: Electron.IpcMainInvokeEvent, webviewId: number, enabled: boolean) => {
      webview.setWebviewSpellCheck(webviewId, enabled);
    },
  } as const

  // Register all handlers by iteration
  for (const [ch, handler] of Object.entries(onHandlers)) {
    ipcMain.on(ch, handler as Parameters<typeof ipcMain.on>[1])
  }
  for (const [ch, handler] of Object.entries(handleHandlers)) {
    ipcMain.handle(ch, handler as Parameters<typeof ipcMain.handle>[1])
  }

  // Compile-time assertion: every contract channel must appear as a key in one of the two objects
  type _OnKeys = keyof typeof onHandlers
  type _HandleKeys = keyof typeof handleHandlers
  type _AllRegistered = RequireAllHandlersRegistered<_OnKeys | _HandleKeys>
  const _check: _AllRegistered = true as _AllRegistered
  void _check
}

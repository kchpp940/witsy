
import * as http from 'http'
import { IncomingMessage, ServerResponse } from 'http'
import { URL } from 'url'

type McpTool = {
  name: string
  description: string
  inputSchema: {
    type: 'object'
    properties: Record<string, unknown>
    required?: string[]
  }
}

type McpResource = {
  uri: string
  name: string
  description?: string
  mimeType?: string
}

type McpPrompt = {
  name: string
  description?: string
  arguments?: Array<{ name: string; description?: string; required?: boolean }>
}

const mockTools: McpTool[] = [
  {
    name: 'echo',
    description: 'Echoes back the input message',
    inputSchema: {
      type: 'object',
      properties: {
        message: { type: 'string', description: 'The message to echo' }
      },
      required: ['message']
    }
  },
  {
    name: 'add',
    description: 'Adds two numbers together',
    inputSchema: {
      type: 'object',
      properties: {
        a: { type: 'number', description: 'First number' },
        b: { type: 'number', description: 'Second number' }
      },
      required: ['a', 'b']
    }
  },
  {
    name: 'get_weather',
    description: 'Gets the weather for a location',
    inputSchema: {
      type: 'object',
      properties: {
        location: { type: 'string', description: 'City name or zip code' },
        unit: { type: 'string', enum: ['celsius', 'fahrenheit'], description: 'Temperature unit' }
      },
      required: ['location']
    }
  },
  {
    name: 'search_files',
    description: 'Search for files in the mock filesystem',
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'Search pattern' },
        path: { type: 'string', description: 'Directory to search in' }
      },
      required: ['pattern']
    }
  }
]

const mockResources: McpResource[] = [
  {
    uri: 'file:///mock/docs/README.md',
    name: 'README.md',
    description: 'Project readme file',
    mimeType: 'text/markdown'
  },
  {
    uri: 'file:///mock/docs/CONFIG.md',
    name: 'CONFIG.md',
    description: 'Configuration guide',
    mimeType: 'text/markdown'
  }
]

const mockPrompts: McpPrompt[] = [
  {
    name: 'code-review',
    description: 'Review code for best practices and potential issues',
    arguments: [
      { name: 'code', description: 'The code to review', required: true },
      { name: 'language', description: 'Programming language' }
    ]
  },
  {
    name: 'explain-concept',
    description: 'Explain a technical concept in simple terms',
    arguments: [
      { name: 'concept', description: 'The concept to explain', required: true }
    ]
  }
]

let sessionIdCounter = 0

function createJsonResponse(data: unknown, id?: number | string): string {
  return JSON.stringify({
    jsonrpc: '2.0',
    id,
    result: data
  })
}

function createErrorResponse(code: number, message: string, id?: number | string): string {
  return JSON.stringify({
    jsonrpc: '2.0',
    id,
    error: { code, message }
  })
}

function handleJsonRpcRequest(body: string): string {
  try {
    const request = JSON.parse(body)
    const { method, params, id } = request

    switch (method) {
      case 'initialize':
        return createJsonResponse({
          protocolVersion: '2024-11-05',
          capabilities: {
            tools: {},
            resources: {},
            prompts: {},
            logging: {}
          },
          serverInfo: {
            name: 'witsy-mcp-mock',
            version: '1.0.0'
          }
        }, id)

      case 'tools/list':
        return createJsonResponse({ tools: mockTools }, id)

      case 'resources/list':
        return createJsonResponse({ resources: mockResources }, id)

      case 'prompts/list':
        return createJsonResponse({ prompts: mockPrompts }, id)

      case 'tools/call': {
        const { name, arguments: args } = params
        return handleToolCall(name, args, id)
      }

      case 'resources/read': {
        const { uri } = params
        return handleResourceRead(uri, id)
      }

      case 'prompts/get': {
        const { name, arguments: promptArgs } = params
        return handlePromptGet(name, promptArgs, id)
      }

      case 'notifications/initialized':
      case 'notifications/cancelled':
        return ''

      default:
        return createErrorResponse(-32601, `Method not found: ${method}`, id)
    }
  } catch {
    return createErrorResponse(-32700, 'Parse error')
  }
}

function handleToolCall(name: string, args: Record<string, unknown> | undefined, id?: number | string): string {
  switch (name) {
    case 'echo':
      return createJsonResponse({
        content: [{ type: 'text', text: `Echo: ${args?.message}` }]
      }, id)

    case 'add': {
      const result = (args?.a as number) + (args?.b as number)
      return createJsonResponse({
        content: [{ type: 'text', text: `Result: ${result}` }]
      }, id)
    }

    case 'get_weather': {
      const location = args?.location
      const unit = args?.unit || 'celsius'
      const temp = unit === 'celsius' ? 22 : 72
      return createJsonResponse({
        content: [{
          type: 'text',
          text: `Weather in ${location}: ${temp}°${unit === 'celsius' ? 'C' : 'F'}, Sunny`
        }]
      }, id)
    }

    case 'search_files': {
      const pattern = args?.pattern
      const path = args?.path || '/'
      return createJsonResponse({
        content: [{
          type: 'text',
          text: `Found files matching "${pattern}" in ${path}:\n- /mock/file1.ts\n- /mock/file2.ts\n- /mock/subdir/file3.ts`
        }]
      }, id)
    }

    default:
      return createErrorResponse(-32601, `Tool not found: ${name}`, id)
  }
}

function handleResourceRead(uri: string, id?: number | string): string {
  const resource = mockResources.find(r => r.uri === uri)
  if (!resource) {
    return createErrorResponse(-32000, `Resource not found: ${uri}`, id)
  }

  const contents: Record<string, string> = {
    'file:///mock/docs/README.md': '# Witsy MCP Mock Server\n\nThis is a mock server for development testing.\n',
    'file:///mock/docs/CONFIG.md': '# Configuration Guide\n\n## Setup\n\n1. Configure your MCP servers in the settings.\n2. Use the mock server for testing.\n'
  }

  return createJsonResponse({
    contents: [{
      uri,
      mimeType: resource.mimeType,
      text: contents[uri] || 'Content not available'
    }]
  }, id)
}

function handlePromptGet(name: string, args: Record<string, unknown> | undefined, id?: number | string): string {
  const prompt = mockPrompts.find(p => p.name === name)
  if (!prompt) {
    return createErrorResponse(-32000, `Prompt not found: ${name}`, id)
  }

  const messages: Array<{ role: string; content: { type: string; text: string } }> = []

  if (name === 'code-review') {
    messages.push({
      role: 'user',
      content: {
        type: 'text',
        text: `Please review this code:\n\`\`\`\n${args?.code || '// no code provided'}\n\`\`\`\n\nLanguage: ${args?.language || 'unknown'}`
      }
    })
  } else if (name === 'explain-concept') {
    messages.push({
      role: 'user',
      content: {
        type: 'text',
        text: `Explain the concept of "${args?.concept || 'unknown'}" in simple terms.`
      }
    })
  }

  return createJsonResponse({ messages }, id)
}

function sendSseEvent(res: ServerResponse, event: string, data: string): void {
  res.write(`event: ${event}\n`)
  res.write(`data: ${data}\n\n`)
}

export function startMcpMockServer(port: number): Promise<http.Server> {
  const sessions = new Map<string, ServerResponse>()

  const server = http.createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url!, `http://${req.headers.host}`)

    if (url.pathname === '/sse' && req.method === 'GET') {
      const sessionId = `session-${++sessionIdCounter}`
      sessions.set(sessionId, res)

      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      })

      sendSseEvent(res, 'endpoint', `/message?sessionId=${sessionId}`)
      console.log(`[mcp-mock] SSE client connected: ${sessionId}`)

      req.on('close', () => {
        sessions.delete(sessionId)
        console.log(`[mcp-mock] SSE client disconnected: ${sessionId}`)
      })

      return
    }

    if (url.pathname === '/message' && req.method === 'POST') {
      const sessionId = url.searchParams.get('sessionId')
      const sseRes = sessionId ? sessions.get(sessionId) : null

      let body = ''
      req.on('data', (chunk) => { body += chunk })
      req.on('end', () => {
        const response = handleJsonRpcRequest(body)
        if (response && sseRes) {
          sendSseEvent(sseRes, 'message', response)
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ status: 'ok' }))
      })
      return
    }

    if (req.method === 'POST') {
      let body = ''
      req.on('data', (chunk) => { body += chunk })
      req.on('end', () => {
        const response = handleJsonRpcRequest(body)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(response)
      })
      return
    }

    if (url.pathname === '/health' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ status: 'ok', server: 'witsy-mcp-mock' }))
      return
    }

    res.writeHead(404)
    res.end('Not found')
  })

  return new Promise((resolve, reject) => {
    server.listen(port, () => {
      console.log(`[mcp-mock] Mock MCP server running on http://localhost:${port}`)
      console.log(`[mcp-mock] SSE endpoint: http://localhost:${port}/sse`)
      console.log(`[mcp-mock] Streamable HTTP endpoint: http://localhost:${port}/`)
      console.log(`[mcp-mock] Available tools: ${mockTools.map(t => t.name).join(', ')}`)
      resolve(server)
    })
    server.on('error', reject)
  })
}

declare const require: NodeRequire
if (require.main === module) {
  const port = parseInt(process.env.MCP_MOCK_PORT || '3000', 10)
  startMcpMockServer(port).catch(console.error)
}

#!/usr/bin/env node
// One-command local start: `npm start` from the repo root.
// Starts the Spring Boot API (port 8080) and the Vite frontend (port 5173, proxies /api) together,
// installs frontend dependencies on first run, prefixes each line with [api]/[web], and stops both
// on Ctrl+C or if either process exits. No extra dependencies; works on Windows, macOS and Linux.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const isWin = process.platform === 'win32'
const backendDir = join(root, 'backend')
const frontendDir = join(root, 'frontend')

if (!existsSync(join(frontendDir, 'node_modules'))) {
  console.log('[web] Installing frontend dependencies (first run only)…')
  const r = spawnSync('npm', ['install'], { cwd: frontendDir, stdio: 'inherit', shell: isWin })
  if (r.status !== 0) process.exit(r.status ?? 1)
}

const children = []
let stopping = false

function run(name, color, cmd, args, cwd) {
  const child = spawn(cmd, args, { cwd, shell: isWin, env: process.env })
  const tag = `\x1b[${color}m[${name}]\x1b[0m `
  const pipe = (stream, out) => {
    let buffer = ''
    stream.on('data', (chunk) => {
      buffer += chunk.toString()
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop()
      for (const line of lines) out.write(tag + line + '\n')
    })
  }
  pipe(child.stdout, process.stdout)
  pipe(child.stderr, process.stderr)
  child.on('exit', (code) => {
    if (!stopping) {
      console.log(`${tag}exited with code ${code}; stopping the other process.`)
      stopAll(code ?? 1)
    }
  })
  children.push(child)
}

function stopAll(code = 0) {
  if (stopping) return
  stopping = true
  for (const c of children) {
    if (c.exitCode !== null) continue
    // On Windows the JVM/Vite run under a shell, so kill the whole process tree.
    if (isWin) spawnSync('taskkill', ['/pid', String(c.pid), '/T', '/F'], { stdio: 'ignore' })
    else c.kill('SIGTERM')
  }
  setTimeout(() => process.exit(code), 500)
}

process.on('SIGINT', () => stopAll(0))
process.on('SIGTERM', () => stopAll(0))

console.log('Starting LeadFlow — API on http://localhost:8080, app on http://localhost:5173 (Ctrl+C stops both)')
// Absolute path: some Windows setups don't resolve executables from the current directory.
const mvnw = join(backendDir, isWin ? 'mvnw.cmd' : 'mvnw')
run('api', '36', isWin ? `"${mvnw}"` : mvnw, ['-q', 'spring-boot:run'], backendDir)
run('web', '35', 'npm', ['run', 'dev'], frontendDir)

import { execFileSync } from 'node:child_process'
import { mkdirSync, copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const cwd = fileURLToPath(new URL('../games/brisa/', import.meta.url))
const output = fileURLToPath(new URL('../site/public/brisa/', import.meta.url))
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
execFileSync(npm, ['run', 'build'], {cwd, stdio:'inherit'})
mkdirSync(output, {recursive:true})
copyFileSync(cwd + 'dist/Brisa.html', output + 'index.html')

import {fileURLToPath} from 'node:url'
import {defineConfig} from 'vitest/config'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  test: {include: ['tests/**/*.test.ts'], environment: 'node'},
  resolve: {alias: {'@': here('./'), 'server-only': here('./tests/stubs/server-only.ts')}},
})

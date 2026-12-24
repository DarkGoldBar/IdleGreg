import { readFile, writeFile } from 'node:fs/promises'

const lineWidth = 100
const bareKey = /^[$_\p{ID_Start}][$_\u200c\u200d\p{ID_Continue}]*$/u

function propertyKey(key) {
  if (key === '__proto__') return '["__proto__"]'
  return bareKey.test(key) ? key : JSON.stringify(key)
}

function literal(value, depth = 0, prefixWidth = 0) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)

  const array = Array.isArray(value)
  const entries = Object.entries(value)
  const [open, close] = array ? ['[', ']'] : ['{', '}']
  if (!entries.length) return open + close

  const indent = '  '.repeat(depth)
  const parts = entries.map(([key, child]) => {
    const prefix = array ? '' : propertyKey(key) + ': '
    return prefix + literal(child, depth + 1, prefix.length)
  })
  const inline = open + (array ? '' : ' ') + parts.join(', ') + (array ? '' : ' ') + close
  if (!inline.includes('\n') && indent.length + prefixWidth + inline.length <= lineWidth) return inline

  return open + '\n' + parts.map(part => indent + '  ' + part + ',\n').join('') + indent + close
}

const files = process.argv.slice(2)
if (!files.length || files.some(file => !file.endsWith('.json'))) {
  console.error('Usage: node scripts/json-to-ts.mjs <file.json> [more.json ...]')
  process.exit(1)
}

for (const file of files) {
  const data = JSON.parse(await readFile(file, 'utf8'))
  const output = file.slice(0, -5) + '.ts'
  const declaration = 'export default '
  await writeFile(output, declaration + literal(data, 0, declaration.length) + '\n', { flag: 'wx' })
  console.log(output)
}

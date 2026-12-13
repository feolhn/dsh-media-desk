// 只接入桌面版，避免终端的 DSH_HOME 指向实验版。
import { text } from 'node:stream/consumers'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { access, readFile } from 'node:fs/promises'

const home = join(homedir(), '.dsh')
const plugin = join(home, 'profiles/desktop/node_modules/dsh-media-desk/src')
const usage = 'moderu prompt | list | get <标题片段> | get --id <ID> | create <稿件.json|->'

async function main([command, arg, id, ...extra]) {
  if (!command || command === '--help') return usage
  if (extra.length || (command === 'get' && arg === '--id' ? !id : !!id)) throw Error(usage)
  const root = join(home, 'media-desk')
  await access(join(root, 'state.json')).catch(() => { throw Error('请先在桌面版 DSH 打开一次自媒体工作台') })
  const load = file => import(pathToFileURL(join(plugin, file)))
  const { Store } = await load('store.js')
  const { deskTools } = await load('desk-tools.js')
  const tools = deskTools(new Store(root))
  const call = (name, args = {}) => {
    const tool = tools.find(t => t.name === name)
    if (!tool) throw Error('请更新桌面版模志插件，缺少 ' + name)
    return tool.execute(args)
  }
  if (command === 'prompt' && !arg) return call('moderu_get_prompt')
  if (command === 'list' && !arg) return call('moderu_get_draft')
  if (command === 'get' && arg) return call('moderu_get_draft', id ? { itemId: id } : { query: arg })
  if (command !== 'create' || !arg) throw Error(usage)
  const json = arg === '-' ? await text(process.stdin) : await readFile(arg, 'utf8')
  const result = JSON.parse(await call('moderu_create_draft', { json }))
  return JSON.stringify({ itemId: result.target, message: result.text })
}

main(process.argv.slice(2)).then(console.log).catch(err => {
  console.error(err.message)
  process.exitCode = 1
})

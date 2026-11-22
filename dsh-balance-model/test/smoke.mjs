import { loadGame, listCharacters } from '../lib/data.js'
import { evaluateAll } from '../lib/model.js'

const game = loadGame(process.env.DSH_BALANCE_DATA_ROOT)
const rows = evaluateAll(game)
if (rows.length < 12) {
  console.error(`expected at least 12 characters, got ${rows.length} from ${game.root}`)
  process.exit(1)
}
console.log(`root=${game.root} characters=${rows.length}`)
console.log('name\trole\toutput\tsupport\tsurvival\tcomposite\tgrade\tdependency')
for (const r of rows) {
  console.log([
    r.name,
    r.role,
    r.scores.output,
    r.scores.support,
    r.scores.survival,
    r.scores.composite,
    r.scores.grade,
    r.team.dependency,
  ].join('\t'))
}

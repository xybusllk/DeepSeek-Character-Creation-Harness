import { defineTool } from '@deepseek-ai/dsh-tools'
import { loadGame, findCharacter } from './data.js'
import { evaluateAll, evaluateCharacter, availableModes, MODEL_INFO } from './model.js'

export const name = 'dsh-balance-model'
export const inject = ['tools']

const OUTPUT = {
  schema: { type: 'object', additionalProperties: true },
  render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
}

function errorResult(error) {
  return {
    ok: false,
    error: String(error?.message || error),
    hint: '确认 data/characters 存在；可用 data_root 指定工作区根目录。',
  }
}

function compact(row) {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    element: row.element,
    weapon: row.weaponType,
    build: row.build,
    mode: row.mode,
    modeLabel: row.modeLabel,
    modes: row.modes,
    skillLevel: row.skillLevel,
    skillLevelMultiplier: row.skillLevelMultiplier,
    growth: row.growth,
    scores: row.scores,
    generation: row.generation,
    charge: row.charge,
    team: row.team,
  }
}

export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'balance_model',
    description: 'Evaluate WaningOath characters on three axes: output, support, survival. Returns 0~100 relative scores, sub-axis raw values, team dependency, and grade. Supports i+j builds (eidolon_rank 0~6, weapon_rank 0~5), dual-mode characters via mode, and mode-specific design roles/generations. Use character=<id or name> for one character, or all=true for the whole roster. This is a screening model, not a DPR calculator.',
    parameters: {
      character: {
        type: 'string',
        description: 'Character id (e.g. char-vera) or Chinese name. Omit and set all=true to score every character.',
      },
      all: {
        type: 'boolean',
        description: 'Score every character in data/characters.',
      },
      eidolon_rank: {
        type: 'number',
        description: 'Eidolon rank i, 0~6. Default 6 (full eidolons).',
      },
      weapon_rank: {
        type: 'number',
        description: 'Signature weapon override rank j, 0~5. Default 5; 0 means body only.',
      },
      mode: {
        type: 'string',
        description: 'Optional skill mode id for dual-mode characters (e.g. windsurge/winderosion, physical/lightning). Omit for default mode.',
      },
      generation: {
        type: 'string',
        description: 'Optional design generation override: G1, G2, or G3. Omit to use the archived design generation.',
      },
      detail: {
        type: 'boolean',
        description: 'Include raw sub-axis values and evidence. Default true.',
      },
      data_root: {
        type: 'string',
        description: 'Optional workspace data directory. Defaults to DSH_BALANCE_DATA_ROOT, workspace data/, or the plugin project data/.',
      },
    },
    output: OUTPUT,
    execute: async (args = {}) => {
      try {
        const game = loadGame(args.data_root)
        const options = {
          eidolonRank: args.eidolon_rank,
          weaponRank: args.weapon_rank,
          mode: args.mode || '',
          generation: args.generation || '',
        }
        if (!args.all && args.character) {
          const character = findCharacter(game, args.character)
          if (!character) return { ok: false, error: `找不到角色：${args.character}` }
          const row = evaluateCharacter(game, character, options)
          return {
            ok: true,
            model: MODEL_INFO,
            availableModes: availableModes(character),
            character: args.detail === false
              ? { ...compact(row), scores: row.scores, team: row.team }
              : row,
          }
        }
        const rows = evaluateAll(game, options)
        return {
          ok: true,
          model: MODEL_INFO,
          count: rows.length,
          scores: args.detail === false ? rows.map(compact) : rows,
        }
      } catch (error) {
        return errorResult(error)
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'balance_model_info',
    description: 'Explain the WaningOath character value model: axes, weights, calibration, composite formula and caveats.',
    parameters: {},
    output: OUTPUT,
    execute: async () => ({ ok: true, model: MODEL_INFO }),
  }))
}

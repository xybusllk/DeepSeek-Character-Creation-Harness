// 角色标签总表。
//
// ⚠️ 客户端还有一份同名副本：`dsh-balance-client/public/app.js` 的 `CHARACTER_TAGS`
//    （静态文件不能 import 这里的模块）。改标签时**两处都要改**，否则 UI 里选不到、
//    导入器不认、LLM 也拿不到正确的 id。
//
// 这里被三处使用：
//   1. dsh-balance-model/lib/importer.js —— 从档案文本里识别标签
//   2. dsh-balance-client/lib/llm.mjs    —— 注入系统提示，让 LLM 知道可用的标签 id
//   3. 客户端 UI                          —— 那份副本（见上）

export const CHARACTER_TAGS = [
  { id: '承伤', description: '该角色拥有极强的承伤能力' },
  { id: '嘲讽', description: '该角色可将指定角色的仇恨值提升' },
  { id: '拆垒特攻', description: '当该角色在场时，全队对护盾造成额外伤害' },
  { id: '反击伤害较高', description: '该角色受击反击的伤害较高' },
  { id: '终结技伤害较高', description: '该角色终结技伤害较高' },
  { id: '元素绽放伤害较高', description: '该角色的元素绽放伤害较高' },
  { id: '元素共鸣伤害较高', description: '该角色的元素共鸣伤害较高' },
  { id: '主力输出', description: '该角色拥有较强输出能力' },
  { id: '异常特攻', description: '当敌方单位类型为异常时我方全队对该敌方单位造成的最终伤害提高10%' },
  { id: '风蚀', description: '可高效运用风蚀异常' },
  { id: '击破', description: '该角色具有较快速为敌方施加「脆弱」与「畏缩」的能力' },
  { id: '可燃', description: '可高效运用可燃异常' },
  { id: '引雷', description: '可高效运用引雷异常' },
  { id: '复伤', description: '可高效运用复伤异常' },
  { id: '异常精通', description: '该角色可使特定异常效果获得增强或该角色能使特定我方目标增加异常积蓄效率' },
  { id: '绽放响应', description: '当队内任意其他角色释放元素绽放时，该角色将响应绽放，进行追加攻击或为自身提供增益' },
  { id: '伤害加深', description: '该角色可使特定目标伤害加深' },
  { id: '行动提前', description: '该角色可使特定目标行动提前' },
  { id: '团结一致', description: '该角色在场的队伍编满4人时我方全队造成的全属性伤害提高10%' },
  { id: '协同攻击', description: '该角色可指定特定我方目标进行协同攻击' },
  { id: '孤胆英雄', description: '有该角色在场的队伍最多编入2人' },
  { id: '附加伤害', description: '该角色可造成附加伤害' },
  { id: '特殊异化', description: '该角色使用特殊异化属性' },
]

export const KNOWN_TAGS = CHARACTER_TAGS.map(tag => tag.id)

/** 给 LLM 看的标签清单（id + 说明）。 */
export function tagCatalogText() {
  return CHARACTER_TAGS.map(tag => `- ${tag.id}：${tag.description}`).join('\n')
}

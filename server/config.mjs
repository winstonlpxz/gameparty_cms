const legacyKeys=new Set(['sourceUrl','sourceRevision','gameSource','documentUrl','documentToken','folderUrl']);
export function cleanRuleContent(value) {
 return String(value)
  .replace(/<title>[^<]*<\/title>\s*/g,'')
  .replace(/<\/?callout\b[^>]*>/g,'')
  .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]*(?:feishu\.cn|larksuite\.com)[^\s)]*\)/gi,'$1')
  .replace(/https?:\/\/[^\s<>"')]*(?:feishu\.cn|larksuite\.com)[^\s<>"')]*/gi,'')
  .replace(/《游戏汇总 AI 填写规则》/g,'平台文本生成规则')
  .replace(/《游戏汇总》/g,'游戏内容库')
  .replace(/《局友团 IP 角色系统 V1\.0》/g,'已确认的角色设定与参考素材')
  .replace(/《图片内容 AI 审核规则》/g,'平台图片审核规则')
  .replace(/《图片内容 AI 生成规则》/g,'平台图片生成规则')
  .replace(/本审核文档/g,'本审核规则')
  .replace(/本文件/g,'本规则')
  .replace(/飞书(?:云文档|文档|电子表格|多维表格)?/g,'平台')
  .replace(/\b(?:feishu|larksuite|lark-cli)\b/gi,'平台')
  .replace('章节顺序与游戏内容库菜单栏字段顺序一致；填写时按下列字段逐项核对。','填写时按平台字段逐项核对。')
  .replace('动手前先读已确认的角色设定与参考素材里的美术语言、五名成员、固定区与可变区、AI 绘图固定前缀和产品画面规范。','生成前必须提供已确认的角色设定、参考素材与画面规范；缺少时停止生成并记录待补充项。')
  .replace('然后原样复制已确认的角色设定与参考素材里的 AI 绘图固定前缀，只在末尾补上本次场景，不要改角色本体那段描述。','使用已提供的角色描述作为固定提示，只补充本次场景，不改动角色设定。')
  .trim();
}
export function independentRecords(value) {
 if(Array.isArray(value))return value.map(independentRecords);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!legacyKeys.has(key)).map(([k,v])=>[k,independentRecords(v)]));
 return typeof value==='string'?cleanRuleContent(value):value;
}
export function ruleConfig(c) {
 if(!c||!Array.isArray(c.rules))throw Error('配置格式不正确。');
 const rules=c.rules.map(r=>({id:r.id,title:({'文本内容 AI 填写规则':'文本生成规则','文本内容 AI 审核规则':'文本审核规则','图片内容 AI 生成规则':'图片生成规则','图片内容 AI 审核规则':'图片审核规则'})[r.title]||cleanRuleContent(r.title),...(r.runtime?{runtime:r.runtime}:{}),category:r.category,enabled:r.enabled,content:cleanRuleContent(r.content)}));
 return {schemaVersion:2,revision:c.revision,updatedAt:c.updatedAt??null,rules,history:[]};
}
export function independentConfig(c){
 const next=ruleConfig(c);
 next.history=(c.history||[]).map(h=>({revision:h.revision,updatedAt:h.updatedAt??null,snapshot:ruleConfig(h.snapshot)}));
 return next;
}

/* 一個人與一批文件的關係，分四種（站主 12-08 交辦）：
     recv     收：收信人與共同收信人
     send     發：發信人與共同署名
     mention  提及：正文提及（本人不是收發人，只在正文被提到）
     other    其他：經手轉交、批示、附件收發
   PersonRoleFacet 多選取聯集；一個都不選等於不篩；「全部相關」是四種全選。網址參數是逗號接的
   代碼（zhu=recv,send）；沒有選任何一種寫 all，與各站原有的「全部」預設值相容。
   某人在某一筆裡扮演哪些角色由各站從自己的資料算（rolesOf），這裡只管代碼、網址與計數，
   框架無關，Node 可直接 import。 */
export const PERSON_ROLES = [
  { value: 'recv', label: '收', hint: '收信人、共同收信人' },
  { value: 'send', label: '發', hint: '發信人、共同署名' },
  { value: 'mention', label: '提及', hint: '正文提及' },
  { value: 'other', label: '其他', hint: '經手轉交、批示、附件收發' },
];
const CODES = PERSON_ROLES.map((r) => r.value);

/* 網址參數 → 角色代碼陣列（依固定次序、去重、略過不認得的）。any 是舊網址「與朱家驊相關」，
   視為全選。 */
export function parseRoleParam(value) {
  const raw = String(value ?? '');
  if (raw === 'any') return [...CODES];
  const picked = new Set(raw.split(',').filter(Boolean));
  return CODES.filter((c) => picked.has(c));
}
export const roleParam = (roles) => (roles.length ? CODES.filter((c) => roles.includes(c)).join(',') : 'all');

/* 一筆的角色集與選取的交集不空即相符；沒選任何一種不篩。 */
export function matchesRoles(have, selected) {
  if (!selected.length) return true;
  for (const r of have) if (selected.includes(r)) return true;
  return false;
}

/* 各角色的筆數（一筆可同時屬於幾種，各算一次）。 */
export function countRoles(items, rolesOf) {
  const out = { recv: 0, send: 0, mention: 0, other: 0 };
  for (const item of items) for (const r of new Set(rolesOf(item))) if (r in out) out[r] += 1;
  return out;
}

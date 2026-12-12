import { ACTIVITY_PATH, activityFit } from './activity-path.js';

export const FIELDS = Object.freeze({
  color:'色', shape:'形と長さ', count:'数と量', language:'言葉',
  memory:'順序と見通し', observe:'観察と予想', logic:'きまりと工夫',
});

// 数の学校と短い復習は、遊びごとに別の記録を持つ。
const PRACTICE_MAX = {school:3, color:1, shape:1, animal:1, hira:2, upper:1, lower:1,
  word:1, count:2, compare:1, missing:1, pattern:1};
const ACTIVITY_MAX = Object.fromEntries(Object.keys(FIELDS).map(key => [key,
  Math.max(...Object.values(ACTIVITY_PATH).filter(a => a.domain === key).map(a => a.stage)) - 1]));
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const within = (x, max) => Number.isSafeInteger(x) && x >= 0 && x <= max;
const empty = () => ({level:0, finished:0, together:0, recent:[]});

function validLog(log, limits, activity) {
  if (log === undefined) return true;
  return object(log) && Object.entries(log).every(([key, part]) =>
    Object.hasOwn(limits, key) && object(part) && within(part.level, limits[key])
    && within(part.finished, Number.MAX_SAFE_INTEGER) && within(part.together, part.finished)
    && (part.unknown === undefined || (activity && within(part.unknown, part.finished - part.together)))
    && Array.isArray(part.recent) && part.recent.length <= Math.min(part.finished, 4)
    && part.recent.every(e => object(e) && typeof e.key === 'string' && e.key.length > 0 && e.key.length <= 24
      && (!activity || ACTIVITY_PATH[e.key]?.domain === key)
      && within(e.retries, 2) && typeof e.help === 'boolean'));
}

export function validGrowth(progress) {
  return validLog(progress.growth, ACTIVITY_MAX, true) && validLog(progress.practice, PRACTICE_MAX, false);
}

// 同じ課題の反復だけでは進めない。比較できる完了だけを、最大４回分参照する。
function advance(old = empty(), key, retries, help, max, comparable) {
  let { level, finished, together, recent } = old;
  if (comparable) {
    recent = [...recent, {key, retries:Math.min(2, retries), help}].slice(-4);
    if (recent.length === 4) {
      const next = level < max && recent.every(e => !e.retries && !e.help)
        && new Set(recent.map(e => e.key)).size >= 2;
      const back = level > 0 && recent.filter(e => e.retries >= 2).length >= 3;
      if (next || back) { level += next ? 1 : -1; recent = []; }
    }
  }
  return {...old, level, finished:finished + 1, together:together + Number(help), recent};
}

export function recordActivity(progress, state) {
  const {domain, stage} = ACTIVITY_PATH[state.id];
  const previous = progress.growth?.[domain];
  const level = previous?.level ?? 0;
  // 背伸びして選んだ課題での試行錯誤や、やさしい復習での成功を混ぜない。
  const comparable = !state.historyIncomplete &&
    (stage === level + 1 || (stage > level + 1 && !state.retries && !state.guided));
  const part = advance(previous, state.id, state.retries ?? 0, Boolean(state.guided), ACTIVITY_MAX[domain], comparable);
  if (state.historyIncomplete && !state.guided) part.unknown = (part.unknown ?? 0) + 1;
  return {...progress, growth:{...progress.growth, [domain]:part}};
}

export function recordPractice(progress, kind, level, target, retries, fixed = false) {
  const previous = progress?.practice?.[kind];
  const part = advance(previous, target, retries, false, PRACTICE_MAX[kind],
    !fixed && level === (previous?.level ?? 0));
  return {...(progress ?? {version:1, completed:[], current:null}), practice:{...progress?.practice, [kind]:part}};
}

export function activityCost(progress, id) {
  const log = progress?.growth?.[ACTIVITY_PATH[id].domain];
  return activityFit(id, log?.level ?? 0) * 5 + (progress?.completed?.includes(id) ? 2 : 0)
    + (log?.recent.at(-1)?.key === id ? 2 : 0);
}

export function startingGuide(progress, id) {
  const {domain, stage} = ACTIVITY_PATH[id];
  const log = progress?.growth?.[domain];
  const level = log?.level ?? 0;
  if (log?.recent.at(-1)?.retries >= 2 || stage > level + 1) return 1;
  return stage <= level ? 2 : 0;
}

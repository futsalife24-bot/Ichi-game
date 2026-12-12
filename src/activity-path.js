// しまの じゅんばんとは べつに、あそびの まなびと てごたえを あらわす。
export const ACTIVITY_PATH = Object.freeze({
  'I01-Q01': { domain: 'color', stage: 1 },
  'I01-Q02': { domain: 'count', stage: 1 },
  'I01-Q03': { domain: 'shape', stage: 1 },
  'I01-Q04': { domain: 'language', stage: 1 },
  'I01-H01': { domain: 'count', stage: 1 },
  'I01-H02': { domain: 'count', stage: 1 },
  'I02-Q01': { domain: 'count', stage: 1 },
  'I02-Q02': { domain: 'color', stage: 1 },
  'I02-Q03': { domain: 'language', stage: 1 },
  'I02-H01': { domain: 'memory', stage: 1 },
  'I02-H02': { domain: 'count', stage: 1 },
  'I03-Q01': { domain: 'count', stage: 2 },
  'I03-Q02': { domain: 'count', stage: 2 },
  'I03-Q03': { domain: 'language', stage: 2 },
  'I03-H01': { domain: 'color', stage: 2 },
  'I03-H02': { domain: 'count', stage: 2 },
  'I03-H03': { domain: 'count', stage: 2 },
  'I04-Q01': { domain: 'shape', stage: 2 },
  'I04-Q02': { domain: 'logic', stage: 1 },
  'I04-Q03': { domain: 'shape', stage: 2 },
  'I04-Q04': { domain: 'count', stage: 3 },
  'I04-H01': { domain: 'shape', stage: 2 },
  'I04-H02': { domain: 'shape', stage: 1 },
  'I05-Q01': { domain: 'count', stage: 2 },
  'I05-Q02': { domain: 'logic', stage: 2 },
  'I05-Q03': { domain: 'memory', stage: 2 },
  'I05-H01': { domain: 'count', stage: 2 },
  'I05-H02': { domain: 'logic', stage: 1 },
  'I06-Q01': { domain: 'count', stage: 2 },
  'I06-Q02': { domain: 'observe', stage: 2 },
  'I06-Q03': { domain: 'observe', stage: 2 },
  'I06-Q04': { domain: 'observe', stage: 1 },
  'I06-H01': { domain: 'observe', stage: 3 },
  'I06-H02': { domain: 'memory', stage: 3 },
  'I07-Q01': { domain: 'logic', stage: 3 },
  'I07-Q02': { domain: 'logic', stage: 3 },
  'I07-Q03': { domain: 'memory', stage: 2 },
  'I07-H01': { domain: 'memory', stage: 3 },
  'I07-H02': { domain: 'logic', stage: 3 },
  'I08-Q01': { domain: 'count', stage: 3 },
  'I08-Q02': { domain: 'logic', stage: 3 },
  'I08-Q03': { domain: 'count', stage: 2 },
  'I08-H01': { domain: 'memory', stage: 3 },
  'I08-H02': { domain: 'logic', stage: 1 },
});

// たかすぎる だんかいより、ふくしゅうを えらびやすくする。
export function activityFit(id, level) {
  const stage = ACTIVITY_PATH[id]?.stage;
  if (stage === undefined || !Number.isInteger(level) || level < 0 || level > 2) return Infinity;
  const target = level + 1;
  return stage > target ? (stage - target) * 2 : target - stage;
}

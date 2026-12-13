import { activityById } from './island-activities.js';
import { ACTIVITY_PATH } from './activity-path.js';
import { activityCost } from './learning-growth.js';

// しまの すみかの ものを つかう あそびだけを さそう。
const invite = (id, story) => ({id, domain:ACTIVITY_PATH[id].domain, story});
export const INVITATION_CHOICES = Object.freeze({
  1: [
    invite('I01-H01', 'ひよこに りんごを ふたつ とどけたいんだ。いっしょに かぞえて おしえてね。'),
    invite('I01-Q01', 'ふうせんが まっているよ。あかい ふうせんを みつけてね。'),
    invite('I01-Q03', 'まるい ものを いっしょに さがそう。'),
    invite('I01-Q04', 'どうぶつの こえを きいて だれか おしえてね。'),
  ],
  2: [
    invite('I02-H02', 'おおきな きの りんごが おちたよ。かごへ いれてね。'),
    invite('I02-Q02', 'きの りんごが すき？ がっこうの かごに あかい ものを あつめよう。'),
    invite('I02-Q03', 'がっこうの カードを みて おなじ もじを さがそう。'),
  ],
  3: [
    invite('I03-H03', 'かえるさんに はっぱを みっつ とどけたいんだ。'),
    invite('I03-H01', 'あかい はなを えらんで おうちへ とどけてね。'),
    invite('I03-Q03', 'パンやさんの りんご、えいごでは なんて いうかな。'),
  ],
  4: [
    invite('I04-H01', 'おうちの やねと かべを くみたてて おしえてね。'),
    invite('I04-Q02', 'こうさくの つくえで あかと あおを ならべよう。'),
    invite('I04-Q04', 'こうさくの みほんと おなじ かずを そろえてね。'),
  ],
  5: [
    invite('I05-Q02', 'おみせの おやつを ふたりに わける しかたを おしえてね。'),
    invite('I05-Q03', 'おみせの えの リストを みて おかいものを しよう。'),
    invite('I05-H02', 'おきゃくさんへ ひとつずつ とどけたいんだ。'),
  ],
  6: [
    invite('I06-Q02', 'かだんの はなに みずを あげて、かわる ようすを みよう。'),
    invite('I06-Q03', 'じっけんの おもりを くらべて おしえてね。'),
    invite('I06-H02', 'はたけの やさいを とって とどけよう。'),
  ],
  7: [
    invite('I07-Q02', 'そらの はしを とおる みちを えの ちずで さがそう。'),
    invite('I07-H02', 'テントへ はこぶ にもつを ふたつに わけてね。'),
    invite('I07-H01', 'そらの ぼうけんを えの じゅんばんで おしえてね。'),
  ],
  8: [
    invite('I08-H01', 'おまつりの じゅんびを して、みんなに きもちを はなそう。あとで かざりを みに こられるよ。'),
    invite('I08-Q02', 'みんなが とおれる いすの ならべかたを おしえてね。あとで ならべた いすを みに こられるよ。'),
    invite('I08-Q03', 'おまつりの みんなと おなじ かずの いすを あつめよう。'),
  ],
});

// あそびの なまえから、どの しまの おさそいかを すぐ ひける ように する。
const CHOICE_ISLAND = new Map(Object.entries(INVITATION_CHOICES).flatMap(([island, pool]) => pool.map(choice => [choice.id, Number(island)])));
const CHOICE_BY_ID = new Map(Object.values(INVITATION_CHOICES).flat().map(choice => [choice.id, choice]));
const PHASES = Object.freeze(['awaiting','choice','playing','done']);
// おなじ ものを つかう あそびどうしを「すきな もの つながり」と みる。
const MEANINGFUL_ASSETS = new Set(['cmFruit','cmPlants','cmShape','cmBread','cmChair','cmCard']);

export const isInvitationIsland = island => Number.isInteger(island) && Object.hasOwn(INVITATION_CHOICES, island);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export function validLearningInvitation(value) {
  if (!isObject(value) || value.version !== 1 || !isInvitationIsland(value.island)) return false;
  if (!PHASES.includes(value.phase)) return false;
  if (!Array.isArray(value.options) || value.options.length !== 2 || new Set(value.options).size !== 2) return false;
  if (!value.options.every(id => typeof id === 'string' && activityById(id)?.island === value.island && CHOICE_ISLAND.get(id) === value.island)) return false;
  if (value.lastChoice !== undefined && value.lastChoice !== null && !value.options.includes(value.lastChoice)) return false;
  if (value.declined !== undefined && typeof value.declined !== 'boolean') return false;
  return value.phase === 'playing' ? value.selected !== null && value.options.includes(value.selected) : value.selected === null;
}

export function chooseLearningInvitations(island, observations, progress, previous) {
  const pool = INVITATION_CHOICES[island];
  if (!pool) throw new RangeError('しまが ありません');
  const counts = observations?.domains ?? {};
  const completed = new Set(progress?.completed ?? []);
  const recent=pool.find(candidate=>candidate.id===progress?.completed?.at(-1));
  const recentAssets=recent ? activityById(recent.id).assets : [];
  const sharedInterest=candidate=>recent && candidate.domain!==recent.domain && activityById(candidate.id).assets.some(asset=>MEANINGFUL_ASSETS.has(asset)&&recentAssets.includes(asset));
  const score = candidate => {
    const domain = candidate.domain;
    const seen = counts[domain]?.completed ?? counts[domain]?.started ?? 0;
    return Math.min(3, seen) * 10 + activityCost(progress, candidate.id)
      + (completed.has(candidate.id) ? 2 : 0) - (sharedInterest(candidate) ? 6 : 0);
  };
  const sorted = [...pool].sort((a,b) => score(a) - score(b) || pool.indexOf(a) - pool.indexOf(b));
  const first = sorted[0];
  const second = sorted.find(item => item.domain !== first.domain) ?? sorted[1];
  if (previous?.island === island && Array.isArray(previous.options)
      && previous.options.length === 2 && previous.options.includes(first.id) && previous.options.includes(second.id)) {
    for (const candidate of sorted) {
      for (const partner of sorted) {
        if (candidate.id !== partner.id && candidate.domain !== partner.domain
            && (!previous.options.includes(candidate.id) || !previous.options.includes(partner.id))) return [candidate, partner];
      }
    }
  }
  return [first, second];
}

export const freshLearningInvitation = (island, observations, progress, previous) => ({
  version:1, island, phase:'awaiting', options:chooseLearningInvitations(island, observations, progress, previous).map(choice => choice.id), selected:null,
  lastChoice:null, declined:false,
});

export const invitationChoice = id => CHOICE_BY_ID.get(id) ?? null;

export const INVITATION_CALL_LINE = 'いっしょに あそぼう！';

export const INVITATION_VOICE_LINES = Object.freeze([
  { id:'invitation-call', lang:'ja', text:INVITATION_CALL_LINE },
  ...[...CHOICE_BY_ID.values()].map(choice=>({id:`invitation-${choice.id}`,lang:'ja',text:choice.story})),
]);

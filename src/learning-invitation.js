import { INVITATION_CALL_LINE, freshLearningInvitation, invitationChoice, isInvitationIsland, validLearningInvitation } from './learning-invitation-state.js';
import { activityById } from './island-activities.js';

const REPEAT_MS = [30000,45000,60000,90000];
const CARD_HEADINGS = Object.freeze({ awaiting:INVITATION_CALL_LINE, choice:'どちらで あそぶ？', playing:'つづきから あそぼう！' });

export function invitationBubblePosition(anchor, size, viewport, obstacles = []) {
  const gap = 12, edge = 10;
  const width = Math.min(size.width, viewport.width - edge * 2);
  const height = Math.min(size.height, viewport.height - edge * 2);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const safe = (left, top) => {
    const box = { left: clamp(left, edge, viewport.width - width - edge), top: clamp(top, edge, viewport.height - height - edge), width, height };
    const clear = obstacles.every(other => box.left + box.width + 6 <= other.left || box.left >= other.right + 6 || box.top + box.height + 6 <= other.top || box.top >= other.bottom + 6);
    return clear ? box : null;
  };
  if (anchor?.visible) {
    const choices = [
      [anchor.x - width / 2, anchor.y - height - gap],
      [anchor.x + gap, anchor.y - height / 2],
      [anchor.x - width - gap, anchor.y - height / 2],
      [anchor.x - width / 2, anchor.y + gap],
    ];
    for (const [left, top] of choices) {
      const box = safe(left, top);
      if (box) return { ...box, guide: false };
    }
  }
  const columns = [viewport.width / 2, viewport.width * .36, viewport.width * .64, viewport.width * .24, viewport.width * .76];
  for (let top = edge; top <= viewport.height - height - edge; top += Math.max(12, height / 2)) {
    for (const x of columns) {
      const box = safe(x - width / 2, top);
      if (box) return { ...box, guide: true };
    }
  }
  // おけない ときも「はなす」は のこし、ほかの ボタンを ふさがない。
  return null;
}

export class LearningInvitation {
  constructor({ save, persist, learning, voice, voiceEnabled = () => true, onFree = () => {}, worldActivity = null }) {
    this.save=save; this.persist=persist; this.learning=learning; this.voice=voice; this.voiceEnabled=voiceEnabled; this.onFree=onFree;
    this.active=false; this.offered=false; this.nearResident=false; this.lastVoice=-Infinity; this.callCount=0; this.dialogOpen=false;
    this.worldActivity=worldActivity;
    if (typeof document !== 'undefined') this.mount();
  }

  mount() {
    if (!document.getElementById('learningInvitationStyle')) {
      const link=document.createElement('link');link.id='learningInvitationStyle';link.rel='stylesheet';link.href='./src/learning-invitation.css';document.head.append(link);
    }
    this.root=document.createElement('div');this.root.id='learningInvitation';this.root.hidden=true;
    this.bubble=document.createElement('button');this.bubble.type='button';this.bubble.className='learning-invitation-bubble';this.bubble.textContent=`${INVITATION_CALL_LINE} はなしかけてね`;
    this.bubble.onclick=()=>this.talk();
    this.card=document.createElement('section');this.card.className='learning-invitation-card';this.card.hidden=true;
    this.card.setAttribute('role','dialog');this.card.setAttribute('aria-modal','true');this.card.setAttribute('aria-label','あそびのおさそい');
    this.root.append(this.bubble,this.card);document.body.append(this.root);
  }

  get state() { return validLearningInvitation(this.save.learningInvitation) ? this.save.learningInvitation : null; }

  // いまの きろくを もとに、この しまの あたらしい おさそいを つくる。
  freshFor(island, previous) {
    return this.saveState(freshLearningInvitation(island,this.save.observations,this.save.islandActivities,previous));
  }

  // おさそいの つごうで しめる ときは、learningClosed で おわりに しない。
  closeLearningQuietly() {
    this.suppressClose=true;
    try { this.learning.close(); } finally { this.suppressClose=false; }
  }

  saveState(next) {
    if (!validLearningInvitation(next)) return false;
    const previous=this.save.learningInvitation;
    this.save.learningInvitation=next;
    try { if (this.persist() !== false) return true; } catch { /* きろくを もどす */ }
    if (previous === undefined) delete this.save.learningInvitation;
    else this.save.learningInvitation=previous;
    return false;
  }

  beginSession() {
    this.stopOwnVoice();this.active=true;this.offered=false;this.dialogOpen=false;this.lastVoice=-Infinity;this.callCount=0;
    this.completeSavedActivity();
    this.render();
  }

  endSession() {
    this.stopOwnVoice();this.active=false;this.dialogOpen=false;this.nearResident=false;
    this.render();
  }

  update({ island, ready, canShow, canSpeak, nearResident, now }) {
    this.nearResident=Boolean(nearResident);
    if (!this.active) return this.render(false);
    if (!this.offered && ready && isInvitationIsland(island)) {
      const saved=this.state;
      if (saved && saved.phase!=='done' && saved.island===island) this.offered=true;
      else this.offered=this.freshFor(island,saved);
    }
    if (ready) this.completeSavedActivity();
    let state=this.state;
    // へんじを するまでは、いま いる しまの じゅうみんが おさそいを ひきつぐ。
    // いちど へんじを した あとは、しまを かえても あらためて よばない。
    if (this.offered && ready && state?.phase === 'awaiting' && state.island !== island && isInvitationIsland(island)) {
      if (this.freshFor(island,state)) state=this.state;
    }
    const visible=Boolean(this.offered && ready && canShow && state && state.island===island && state.phase!=='done');
    this.render(visible);
    const interval=REPEAT_MS[Math.min(Math.max(this.callCount-1,0),REPEAT_MS.length-1)];
    if (visible && !this.dialogOpen && state.phase==='awaiting' && canSpeak && this.voiceEnabled() && Number.isFinite(now) && now-this.lastVoice>=interval) {
      this.lastVoice=now;
      this.callCount++;
      this.say({say:INVITATION_CALL_LINE,sub:INVITATION_CALL_LINE,lang:'ja'});
    }
  }

  talk(nearResident=this.nearResident) {
    if (!this.active || !nearResident || !this.visible || this.state?.phase==='done') return false;
    this.dialogOpen=true;this.render(true);return true;
  }

  respond(answer) {
    const state=this.state;
    if (!this.active || !this.dialogOpen || state?.phase!=='awaiting') return false;
    if (answer==='walk') return this.finish();
    if (answer!=='accept') return false;
    if (!this.saveState({...state,phase:'choice'})) return false;
    this.render(true);this.speakStory(state.options[0]);return true;
  }

  choose(id) {
    const state=this.state;
    if (!this.active || !this.dialogOpen || !state || !['choice','playing'].includes(state.phase) || !state.options.includes(id)) return false;
    if (state.phase==='playing' && state.selected!==id) return false;
    if (this.worldActivity?.supports(id)) {
      if (!this.worldActivity.canStart(id)) return false;
      // あそびの かいしと おさそいの しゅうりょうを、いちどに きろくする。
      this.save.learningInvitation={...state,phase:'done',selected:null,lastChoice:id,declined:false};
      let started=false;
      try { started=this.worldActivity.start(id)===true; }
      catch { started=false; }
      if (!started) {
        this.save.learningInvitation=state;
        this.dialogOpen=true;this.render(true);
        this.onFree();return false;
      }
      this.dialogOpen=false;this.stopOwnVoice();this.render(false);
      this.onFree();return true;
    }
    if (this.hasSavedCompletion()) return this.completeSavedActivity();
    if (!this.learning?.open?.(state.island)) return false;
    if (!this.learning.startActivity(id,this.resumable(id))
        || (state.phase==='choice' && !this.saveState({...state,phase:'playing',selected:id}))) {
      this.closeLearningQuietly();
      return false;
    }
    this.dialogOpen=false;this.render(false);return true;
  }

  learningClosed() {
    if (this.active && !this.suppressClose && this.state?.phase==='playing') this.finish();
  }

  activityCompleted({kind}={}) {
    if (!this.active || this.state?.phase!=='playing' || this.state.selected!==kind) return false;
    if (!this.finish()) return false;
    this.learning?.close?.();return true;
  }

  // とちゅうまで あそんだ ものは、つづきから はじめる。
  resumable(id) {
    const current=this.save.islandActivities?.current;
    return current?.id===id && !current.done;
  }

  hasSavedCompletion() {
    const state=this.state, activities=this.save.islandActivities;
    return Boolean(state?.phase==='playing' && state.selected
      && activities?.current?.id===state.selected && activities.current.done===true
      && activities.completed?.includes(state.selected));
  }

  completeSavedActivity() {
    if (!this.active || !this.hasSavedCompletion()) return false;
    this.offered=true;
    return this.finish();
  }

  finish() {
    const state=this.state;
    if (!this.active || !state || state.phase==='done') return false;
    if (!this.saveState({...state,phase:'done',selected:null,lastChoice:state.selected ?? null,declined:state.selected === null})) return false;
    this.dialogOpen=false;this.render(false);this.onFree();return true;
  }

  speakStory(id) {
    const story=invitationChoice(id)?.story;
    if (!story || !this.voiceEnabled()) return false;
    this.say({say:story,sub:story,lang:'ja'});
    return true;
  }

  say(line) {
    this.voice?.say?.(line);
    this.voiceToken=Number.isInteger(this.voice?.token)?this.voice.token:null;
  }

  stopOwnVoice() {
    if (this.voiceToken !== undefined && (this.voiceToken === null || this.voice?.token === this.voiceToken)) this.voice?.stop?.();
    this.voiceToken=undefined;
  }

  positionBubble(anchor, viewport, obstacles=[]) {
    if (!this.visible || !this.bubble) return null;
    const size=this.bubble.getBoundingClientRect();
    const place=invitationBubblePosition(anchor,size,viewport,obstacles);
    this.bubble.style.visibility=place?'':'hidden';
    if (!place) return null;
    this.bubble.style.left=`${place.left}px`;
    this.bubble.style.top=`${place.top}px`;
    this.bubble.dataset.guide=place.guide?'true':'false';
    return place;
  }

  render(visible=false) {
    const state=this.state;
    this.visible=Boolean(this.active && visible && state?.phase!=='done');
    if (!this.root) return;
    const key=JSON.stringify([this.active,this.visible,this.dialogOpen,this.nearResident,this.residentName,this.residentIcon,state?.phase,state?.selected,state?.options,this.save.islandActivities?.current?.id,this.save.islandActivities?.current?.done]);
    if (key===this.renderKey) return;
    this.renderKey=key;
    this.root.hidden=!this.visible || !state;
    if (this.root.hidden) return;
    this.bubble.hidden=this.dialogOpen;
    const caller=this.residentName?`${this.residentIcon ?? '🌼'} ${this.residentName}：`:'';
    const label=this.nearResident ? (state.phase==='awaiting'?'あそぼう':'つづき') : 'こっちだよ';
    this.bubble.textContent=`${this.residentIcon ?? '🌼'} ${label}`;
    this.bubble.setAttribute('aria-label',caller+(state.phase==='awaiting'?INVITATION_CALL_LINE:'あそびの つづきが あるよ。'));
    this.bubble.disabled=!this.nearResident;
    this.bubble.title=this.nearResident?'はなしかける':'じゅうみんの ちかくで はなしかけてね';
    this.card.hidden=!this.dialogOpen;
    if (!this.dialogOpen) return;
    this.card.replaceChildren();
    const p=document.createElement('p');p.textContent=CARD_HEADINGS[state.phase];this.card.append(p);
    const button=(label,click,parent=this.card)=>{const item=document.createElement('button');item.type='button';item.textContent=label;item.onclick=click;parent.append(item);};
    if (state.phase==='awaiting') {
      button('あそぶ',()=>this.respond('accept'));
      button('じゆうに あるきたい',()=>this.respond('walk'));
      return;
    }
    const ids=state.phase==='playing'?[state.selected]:state.options;
    const choices=document.createElement('div');
    choices.className='learning-invitation-choices';
    this.card.append(choices);
    for (const id of ids) {
      const choice=invitationChoice(id), activity=activityById(id);
      const group=document.createElement('div');choices.append(group);
      const line=document.createElement('p');line.className='learning-invitation-story';line.textContent=choice.story;group.append(line);
      button('🔊 おはなしを きく',()=>this.speakStory(id),group);
      button(`${this.resumable(id)?'▶ つづきから　':''}${activity.icon} ${activity.title}`,()=>this.choose(id),group);
    }
    button('あとで あるく',()=>this.finish());
  }
}

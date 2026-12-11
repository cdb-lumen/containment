import {recipeGoalValue, repeatCoreOf, repeatFit} from '../repeatCore';
import { isStationLinkId, stationCard, type StationLinkId } from '../../game/roguelike/stations';
import {noteModuleFit} from '../hud/moduleFitNotice';
import {MUTATION_CATALOG} from '../../game/roguelike/mutationCatalog';
import {offeredHandling} from '../boonBenefits';
import {HANDLING, isModuleDecision, type ModuleDecision} from '../../game/roguelike/handlingVariants';
import {FIELD_RECORD_KEY, LIAISON_KEY, RECIPE_PREFERENCE_KEY, LIAISON_THRESHOLD, liaisonProgress, fieldCardId, loadFieldRecord, recordClaim, recordRunEnd, refreshFieldRecord, saveFieldRecord, type FieldRecord} from '../fieldRecord';
import '../styles/field-record.css';
import {emptySlotCues} from '../hud/emptySlotCues';
import type {DepthGame} from '../../DepthGame';
import type {DepthRenderer} from '../../render/DepthRenderer';
import type {InputController} from '../../InputController';
import type {AudioSystem} from '../../game/audio/AudioSystem';
import {loadAudioPreferences, saveAudioPreferences} from '../../game/audio/preferences';
import {loadCheckpoint} from '../../game/roguelike/checkpoints';
import {generateRun, runLength} from '../../game/roguelike/run';
import type {HitConfirmation} from '../hud/HitConfirmation';
import {clearClosingLessons,getRunStats, getUiPhase, hasAudioDirector, playUiCue} from '../gameAdapter';
import {el} from '../shell';
import {icon} from '../icons';
import {controlsScreen,escapeHtml,titleScreen,systemScreen} from './initialTemplates';
import type {PauseTab} from './templates';
import '../styles/screens.css';
import '../styles/division-cache.css';
import {ABILITY_CATALOG,RIG_CATALOG} from '../../game/abilities/catalog';
import {boonMeta,CORE_DIVISION_IDS,DIVISIONS,type CoreDivisionId,type RewardSourceId} from '../../game/roguelike/divisions';
import {clearRoomRecord} from '../storyPresentation';
import {revealTitleLayers} from './title/keyArt';
import {installBoonInspection} from './boonInspection';

export type ScreenSettings = {
  render(): string;
  bind(root: HTMLElement): void;
  reset?(): void;
  readonly quality: 'high'|'low';
};
export type ScreenContext = {
  game: DepthGame;
  renderer: DepthRenderer;
  input: InputController;
  audio: AudioSystem;
  confirmation: HitConfirmation;
  storage: Storage|null;
  pause: () => void;
  start: (resume?: boolean, retry?: boolean, liaison?:CoreDivisionId) => void;
  graphicsLost: () => boolean;
  recovering: () => boolean;
  settings?: ScreenSettings;
};

/** Owns blocking screens and native actions; simulation remains behind public methods. */
export function createScreens(context: ScreenContext) {
  const {game, renderer, input, audio, confirmation, storage, pause, start} = context;
  let stationSession:ReadonlySet<string>|undefined, stationOfferState:'unknown'|'unseen'='unknown';
  const shownStationLinks=new Set<StationLinkId>();
  let fieldRecord=loadFieldRecord(storage), fieldChange:ReturnType<typeof recordRunEnd>|undefined, fieldRecorded='', fieldSeeded=false;
  // Another tab may have finished expeditions since this one last read the record: start every write from what is stored.
  const refreshField=()=>{if(!fieldSeeded)fieldRecord=refreshFieldRecord(storage,fieldRecord);};
  const fieldSeed=()=>{const {version,seed}=game.expedition.run;return `${version}:${seed}`;};
  const fieldRunId=()=>fieldRecord.active?.seed===fieldSeed()?fieldRecord.active.id:fieldSeed();
  const claimFieldCard=(id:string|undefined)=>{
    refreshField();
    const updated=recordClaim(fieldRecord,id,fieldRunId());
    if(updated!==fieldRecord){fieldRecord=updated;saveFieldRecord(storage,fieldRecord);}
  };
  const disposeBoonInspection = installBoonInspection(el('overlay'));
  let secondary:typeof import('./templates')|undefined;
  let secondaryLoad:Promise<void>|undefined;
  let difficultyOpen = false;
  let pendingDifficulty = '';
  const modes = ['story','standard','veteran'] as const;
  let selectedDifficulty: typeof modes[number] = 'standard';
  try { const saved = storage?.getItem('containment.difficulty.v1'); if (modes.includes(saved as typeof modes[number])) selectedDifficulty = saved as typeof modes[number]; } catch {}
  const unlockedLiaison=(value:string|null|undefined)=>{
    if(!fieldRecord.runs)return undefined;
    const id=CORE_DIVISION_IDS.find(id=>id===value);
    return id&&liaisonProgress(fieldRecord)[id].unlocked?id:undefined;
  };
  let selectedLiaison='none';
  try {selectedLiaison=unlockedLiaison(storage?.getItem(LIAISON_KEY))??'none';}catch{}
  const activeLiaison=()=>unlockedLiaison(selectedLiaison);
  const liaisonCards=()=>{
    if(!fieldRecord.runs)return '';
    const progress=liaisonProgress(fieldRecord), selected=activeLiaison()??'none';
    return `<section class="mission-liaisons" aria-labelledby="liaison-title"><h3 id="liaison-title">Division Liaison</h3><p>Optional. A liaison steers your Caches toward one Division. It adds no stats; your first Resonance just comes sooner.</p><div class="liaison-cards"><button id="liaison-none" data-liaison="none" aria-pressed="${selected==='none'}"><b>None</b><span>Follow the expedition’s signals.</span></button>${CORE_DIVISION_IDS.map(id=>{
      const division=DIVISIONS[id], {count,unlocked}=progress[id], tactical=ABILITY_CATALOG[RIG_CATALOG[id].abilities.tactical].name;
      return `<button id="liaison-${id}" data-liaison="${id}" aria-pressed="${selected===id}" ${unlocked?'':'aria-disabled="true"'} style="--division:${division.color}"><b>${division.name}</b>${unlocked?`<span>Starting Cache always offers ${tactical}. A ${division.short} signal is offered whenever it can be, until its Resonance is active.</span>`:`<small>Locked</small><span>${count} / ${LIAISON_THRESHOLD} ${division.short} cards taken</span><progress aria-label="${division.short} cards taken" value="${count}" max="${LIAISON_THRESHOLD}"></progress>`}</button>`;
    }).join('')}</div></section>`;
  };
  const difficultyCards = () => `<section class="panel difficulty-panel" aria-labelledby="difficulty-title"><h2 id="difficulty-title">Mission Profile</h2><div class="difficulty-cards">${modes.map((mode,index)=>`<button id="difficulty-${mode}" data-difficulty="${mode}" aria-pressed="${selectedDifficulty===mode}"><b>${['Story','Standard','Veteran'][index]}</b><span>${['More healing, gentler enemy pressure.','The balanced, intended expedition challenge.','Fiercer attacks, scarce breathing room.'][index]}</span></button>`).join('')}</div>${liaisonCards()}<div class="difficulty-actions"><button id="difficulty-back" class="quiet">Back</button><button id="difficulty-begin" class="primary">Begin expedition ${icon('arrow','screen-arrow')}</button></div></section>`;
  let settingsOpen = false;
  let creditsOpen = false;
  let controlsOpen = false;
  let recoveryPending = false;
  let recoveryFocus = '';
  let recoveryStatus = '';
  let selectedRoute = '';
  let routeNode = '';
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let screenKey = '';
  let previousStatus = '';
  let dismissedRecord = '';
  let pendingHandling: {key:string; selected?:ModuleDecision; run:DepthGame['expedition']['run']} | undefined;
  let pendingSignal: { form?: ModuleDecision; key?: string; options: readonly RewardSourceId[]; run: DepthGame['expedition']['run'] } | undefined;
  let pauseTab: PauseTab = 'resume';
  let legacyQuality: 'high'|'low' = 'high';
  let audioPreferences = loadAudioPreferences(storage);

  // Retain the original audio controls until the persisted settings view is supplied.
  function legacySettings(): string {
    return `<div class="settings"><label>Graphics<select id="quality"><option value="high" ${legacyQuality==='high'?'selected':''}>High</option><option value="low" ${legacyQuality==='low'?'selected':''}>Low</option></select></label><div class="sound-settings"><div class="sound-heading"><label for="master-volume">Master volume</label><output id="volume-value" for="master-volume">${Math.round(audioPreferences.master*100)}%</output></div><div class="sound-controls"><input id="master-volume" type="range" min="0" max="100" step="1" value="${Math.round(audioPreferences.master*100)}" aria-valuetext="${Math.round(audioPreferences.master*100)} percent${audioPreferences.muted?', muted':''}"><button id="sound" class="text-button" aria-label="Mute sound" aria-pressed="${audioPreferences.muted}">${audioPreferences.muted?'Unmute':'Mute'}</button></div></div>${controlsScreen()}<a href="${import.meta.env.BASE_URL}audio-credits.html" target="_blank" rel="noopener">Credits ↗</a></div>`;
  }

  function listen(id: string, callback: () => void): void {
    el('overlay').querySelector<HTMLElement>(`[id="${id}"]`)?.addEventListener('click', () => {
      if ((context.graphicsLost() || recoveryPending) && !['recover','graphics-continue'].includes(id)) return;
      callback();
    });
  }

  function closeDrawer(): void {
    const focus=settingsOpen?'settings':controlsOpen?'controls':'menu-credits';
    settingsOpen=false;controlsOpen=false;creditsOpen=false;
    playUiCue(audio,'back');syncScreen(true);el('overlay').querySelector<HTMLElement>(`[id="${focus}"]`)?.focus();
  }

  function continueGraphics(): void {
    if (context.graphicsLost() || context.recovering()) return;
    recoveryPending=false;syncScreen(true);
    // Combat always returns to pause; only the player's Resume releases it.
    const restored=recoveryFocus?el('overlay').querySelector<HTMLElement>(`[id="${recoveryFocus}"]`):null;
    if(restored)restored.focus();else {const panel=el('overlay').firstElementChild as HTMLElement|null;if(panel){panel.tabIndex=-1;panel.focus();}}
  }

  function updateSound(): void {
    audio.setMasterVolume(audioPreferences.muted?0:audioPreferences.master);
    saveAudioPreferences(storage,audioPreferences);
    const percent=Math.round(audioPreferences.master*100);
    el('volume-value').textContent=`${percent}%`;
    el('master-volume').setAttribute('aria-valuetext',`${percent} percent${audioPreferences.muted?', muted':''}`);
    el('sound').textContent=audioPreferences.muted?'Unmute':'Mute';
    el('sound').setAttribute('aria-pressed',String(audioPreferences.muted));
  }

  function setPauseTab(tab: PauseTab, focusTab = false): void {
    pauseTab = tab;
    playUiCue(audio,'tab');
    syncScreen(true);
    if (focusTab) el(`tab-${tab}`).focus();
  }

  function positionBuildTooltip(card: HTMLElement): void {
    const tooltip=card.querySelector<HTMLElement>('.boon-tooltip');
    const panel=card.closest('.panel')?.getBoundingClientRect();
    if (!tooltip || !panel) return;
    const box=card.getBoundingClientRect(), width=tooltip.offsetWidth;
    const left=box.left+box.width/2-width/2;
    const shift=Math.max(panel.left+8-left,Math.min(0,panel.right-8-left-width));
    card.style.setProperty('--tooltip-shift',`${shift}px`);
  }

  const emptySlotCue=()=>playUiCue(audio,'slot-empty');
  emptySlotCues.set(game,emptySlotCue);
  let recipeReceipt: {revision:number;name:string;logistics:boolean}|undefined;
  let installedBonus: {node:string;offer:DepthGame['rewardOffers'][number]}|undefined;
  let bonusPulse=false;
  let revealTimer: number|undefined;
  function revealDraft(): void {
    window.clearTimeout(revealTimer);
    const offers=game.rewardOffers;
    if(!offers.length) return;
    playUiCue(audio,'draft-reveal');
    const capstone=offers.findIndex(offer=>offer.class==='crosslink'||offer.class==='singular');
    const best=offers.reduce((index,offer,i)=>offer.tier>offers[index].tier?i:index,0);
    const index=capstone>=0?capstone:best, tier=offers[index].tier;
    const cue=capstone>=0?'capstone-reveal':([null,'rarity-enhanced','rarity-prototype','rarity-experimental'] as const)[tier];
    if(cue) revealTimer=window.setTimeout(()=>{
      if(game.status==='reward'&&!pendingSignal&&!context.graphicsLost()) playUiCue(audio,cue);
    },50+index*60+tier*10);
  }

  function commitReward(key?: string, signal?: RewardSourceId, deliberate = false, hazard = false, form?: ModuleDecision): void {
    if(context.graphicsLost()||recoveryPending||game.status!=='reward') return;
    if(bonusPulse)return;
    const picked=game.rewardOffers.find(offer=>offer.key===key),wasBonus=game.expedition.run.bonusDraft;
    if(key!==undefined) {
      const module=game.moduleHandling(key);
      const pin=game.expedition.run.recipePin;
      const completing=pin&&picked?.station===pin&&!game.expedition.build.stationCards?.includes(pin);
      const logistics=game.rewardSource==='logistics';
      if(!game.chooseOffer(key,signal,hazard,form)) return;
      if(completing&&game.expedition.build.stationCards?.includes(pin)) {
        const name=stationCard(pin)?.definition.name;
        if(name) recipeReceipt={revision:game.roomRevision,name,logistics};
      }
      if(module&&(form==='a'||form==='b')&&form!==module.current){
        const {amplifier}=module, name=MUTATION_CATALOG[amplifier].name, fit=HANDLING[amplifier][form].name;
        noteModuleFit(game,amplifier,module.kind==='exchange'?`${name} fitted · ${fit}`:`${name} switched to ${fit}`);
      }
      if(module?.kind==='exchange'&&(form==='a'||form==='b'))claimFieldCard(module.amplifier);
      else if(picked)claimFieldCard(fieldCardId(picked));
    } else if(!game.claimResources(null,signal,hazard)) return;
    pendingSignal=undefined;
    pendingHandling=undefined;
    if(deliberate) playUiCue(audio,'signal-select');
    if(key!==undefined) playUiCue(audio,picked?.kind==='overclock'?'overclock-acquired':'boon-acquired');
    if(picked&&!wasBonus&&game.expedition.run.bonusDraft){
      installedBonus=game.expedition.run.bonusDraftReason?undefined:{node:game.node.id,offer:picked};
      const root=el('overlay'),panel=root.querySelector<HTMLElement>('[data-reward-step]');
      panel?.querySelector('.handling-fit')?.remove();
      panel?.setAttribute('data-reward-step','install');
      if(panel)panel.inert=true;
      root.querySelector<HTMLElement>(`[data-mutation="${picked.key}"]`)?.setAttribute('data-chosen','true');
      bonusPulse=true;
      window.clearTimeout(revealTimer);
      window.setTimeout(()=>{bonusPulse=false;syncScreen(true);if(!context.graphicsLost()&&!recoveryPending)revealDraft();},matchMedia('(prefers-reduced-motion: reduce)').matches?0:250);
      return;
    }
    syncScreen();
  }

  function showSignals(root: HTMLElement): void {
    const panel=root.querySelector<HTMLElement>('[data-reward-step]');
    if(!panel||!pendingSignal||!secondary) return;
    const {key,options,form}=pendingSignal;
    panel.dataset.rewardStep='signal';
    for(const child of panel.children) {
      if(!(child instanceof HTMLElement)||child.matches('.save-note')) continue;
      if(!child.matches('.choice-grid')) child.inert=true;
      else for(const card of child.querySelectorAll<HTMLButtonElement>('[data-mutation]')) {
        card.inert=true;
        if(card.dataset.mutation===key){
          card.dataset.chosen='true';
          const offer=game.rewardOffers.find(item=>item.key===key);
          const module=offer&&game.moduleHandling(offer.key);
          const id=offer&&(offeredHandling(game.expedition.build,offer)||(module?.kind==='exchange'?module.amplifier:null));
          const name=card.querySelector('h3'), line=card.querySelector('.division-description');
          const moduleLine=card.querySelector('.division-module-choice');
          if(module&&moduleLine){
            if(module.kind==='exchange'&&(form==='a'||form==='b')){
              const division=DIVISIONS[boonMeta(module.amplifier).division];
              card.dataset.tier='0';
              card.style.setProperty('--division',division.color);
              card.style.setProperty('--rarity','var(--division)');
              const band=card.querySelector('.division-band');
              if(band)band.textContent=division.short;
              card.querySelector('.division-card-meta')?.remove();
              card.querySelector('.division-hints')?.remove();
              moduleLine.textContent='Exchanged Module · Standard · Level 1';
            }else{
              moduleLine.textContent=module.kind==='exchange'?'Take the level':
                `${MUTATION_CATALOG[module.amplifier].name} · ${form==='a'||form==='b'?HANDLING[module.amplifier][form].name:'Original'}`;
            }
            name?.after(moduleLine);
          }
          if(id&&(form==='a'||form==='b')){
            if(name)name.textContent=`${module?MUTATION_CATALOG[id].name:name.textContent} · ${HANDLING[id][form].name}`;
            if(line)line.textContent=HANDLING[id][form].line;
          }
        }
      }
    }
    const signals=document.createElement('template');
    signals.innerHTML=secondary.signalPanel(game,options,key,form);
    (panel.querySelector('.choice-grid')??panel.querySelector('.requisition-header'))?.after(signals.content);
    root.querySelectorAll<HTMLButtonElement>('[data-signal]').forEach(button=>button.addEventListener('click',()=>{if(button.isConnected&&pendingSignal)commitReward(key,button.dataset.signal as RewardSourceId,true,button.hasAttribute('data-hazard'),form);}));
    root.querySelector('[data-signal-back]')?.addEventListener('click',backFromSignal);
    bindRecipePins(root);
  }

  function backFromSignal(): void {
    if(!pendingSignal||context.graphicsLost()||recoveryPending) return;
    const {key,form}=pendingSignal, root=el('overlay'), panel=root.querySelector<HTMLElement>('[data-reward-step]');
    const revision=game.expedition.heldSpread;
    pendingSignal=undefined;
    if(form&&key){
      game.holdRewardChoice(key);
      pendingHandling={key,selected:form,run:game.expedition.run};
      syncScreen(true);
      return;
    }
    game.holdRewardChoice(null);
    if(revision&&revision!=='current'){
      syncScreen(true);
      const cards=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-mutation]'));
      (cards.find(card=>card.dataset.mutation===key)??cards[0]??root.querySelector<HTMLButtonElement>('#claim,#salvage'))?.focus({preventScroll:true});
      return;
    }
    if(!panel)return;
    panel.querySelector('.division-signals')?.remove();
    panel.dataset.rewardStep='cards';
    for(const child of panel.children) if(child instanceof HTMLElement) child.inert=false;
    for(const card of panel.querySelectorAll<HTMLButtonElement>('[data-mutation]')){
      card.inert=false;delete card.dataset.chosen;
      if(card.dataset.mutation===key) card.focus({preventScroll:true});
    }
    if(!key) root.querySelector<HTMLElement>('#claim,#salvage')?.focus({preventScroll:true});
  }

  function showHandling(root: HTMLElement): void {
    if(!pendingHandling||!secondary) return;
    const {key,selected}=pendingHandling;
    const offer=game.rewardOffers.find(card=>card.key===key);
    const panel=root.querySelector<HTMLElement>('[data-reward-step]');
    if(!offer||!panel) return;
    panel.dataset.rewardStep='handling';
    for(const child of panel.children) if(child instanceof HTMLElement&&!child.matches('.save-note')) child.inert=true;
    const subject=game.moduleHandling(key)?.amplifier??offeredHandling(game.expedition.build,offer);
    panel.insertAdjacentHTML('beforeend',secondary.handlingPanel(game,offer,selected,repeatFit(game,subject)));
    for(const [index,button] of [...panel.querySelectorAll<HTMLButtonElement>('button[data-handling]')].entries()){
      const form=button.dataset.handling;
      if(!isModuleDecision(form))continue;
      const detail=panel.querySelector<HTMLElement>(`[data-handling-detail="${form}"]`);
      if(detail){detail.id=`handling-detail-${index}`;button.setAttribute('aria-controls',detail.id);}
      button.setAttribute('aria-expanded','false');
      button.addEventListener('click',()=>{if(button.isConnected&&pendingHandling) openReward(key,form);});
    }
    panel.querySelector('[data-handling-back]')?.addEventListener('click',()=>{
      if(!pendingHandling||context.graphicsLost()||recoveryPending) return;
      pendingHandling=undefined;
      game.holdRewardChoice(null);
      syncScreen(true);
      root.querySelector<HTMLElement>(`[data-mutation="${key}"]`)?.focus({preventScroll:true});
    });
    (panel.querySelector<HTMLElement>(`[data-handling="${selected??''}"]`)??panel.querySelector<HTMLElement>('button[data-handling]'))?.focus();
  }

  function openReward(key?: string, form?: ModuleDecision): void {
    if(bonusPulse||pendingSignal||context.graphicsLost()||recoveryPending||game.status!=='reward') return;
    const offer=game.rewardOffers.find(card=>card.key===key);
    const root=el('overlay');
    if(offer&&(offeredHandling(game.expedition.build,offer)||game.moduleHandling(offer.key))&&!form){
      if(pendingHandling)return;
      game.holdRewardChoice(offer.key);
      pendingHandling={key:offer.key,run:game.expedition.run};
      syncScreen(true);
      return;
    }
    const module=key&&game.moduleHandling(key);
    if(module&&form&&!game.holdRewardChoice(key,form))return;
    const options=game.signalOptions(key);
    if(options.length<2&&!game.hazardOptions(key).length) {commitReward(key,options[0],false,false,form);return;}
    if(!module)game.holdRewardChoice(key??'claim',form);
    pendingSignal={key,options,form,run:game.expedition.run};
    if(pendingHandling){pendingHandling=undefined;syncScreen(true);}
    else showSignals(root);
    root.querySelector<HTMLElement>('[data-signal]')?.focus({preventScroll:true});
  }

  function bindRecipePins(root: HTMLElement) {
    const nextPins=[...root.querySelectorAll<HTMLButtonElement>('[data-recipe-next]')]
      .map(button=>({button,label:button.dataset.recipeLabel??(button.dataset.recipeLabel=button.textContent??'')}));
    const preferenceValue=(button: HTMLButtonElement)=>{
      const {recipePin,returnFit,repeat}=button.dataset;
      return recipePin&&isStationLinkId(recipePin)?recipeGoalValue(recipePin,repeat!==undefined,returnFit):recipePin;
    };
    const syncNextPins=()=>{
      let selected:string|null|undefined;
      try{selected=storage?.getItem(RECIPE_PREFERENCE_KEY);}catch{}
      for(const {button,label} of nextPins){
        const active=selected===preferenceValue(button);
        button.textContent=!active?label:button.hasAttribute('data-repeat')?'Cancel Repeat':'Unpin for next expedition';
        button.setAttribute('aria-pressed',String(active));
      }
    };
    syncNextPins();
    root.querySelectorAll<HTMLButtonElement>('[data-recipe-pin]').forEach(button=>{
      if(button.dataset.recipeBound)return;
      button.dataset.recipeBound='true';
      button.addEventListener('click',()=>{
        const id=button.dataset.recipePin;
        const next=button.hasAttribute('data-recipe-next');
        if(!id||!isStationLinkId(id)&&!(next&&repeatCoreOf(id)))return;
        if(next){
          try {
            if(!storage)throw new Error('Preferences unavailable');
            const value=preferenceValue(button)??id;
            if(storage.getItem(RECIPE_PREFERENCE_KEY)===value)storage.removeItem(RECIPE_PREFERENCE_KEY);
            else storage.setItem(RECIPE_PREFERENCE_KEY,value);
            syncNextPins();
          } catch {
            button.textContent='Could not save your recipe pin';
          }
          return;
        }
        const inLoadoutCatalog=!!button.closest('.loadout-recipes');
        if(!isStationLinkId(id)||!game.pinRecipe(id))return;
        if(pendingSignal){
          const {key,form}=pendingSignal;
          pendingSignal={key,form,options:game.signalOptions(key),run:game.expedition.run};
        }
        syncScreen(true);
        const catalog=inLoadoutCatalog?root.querySelector<HTMLDetailsElement>('.loadout-recipes'):null;
        if(catalog)catalog.open=true;
        const replacement=(catalog??root.querySelector('.division-signals')??root).querySelector<HTMLButtonElement>(`[data-recipe-pin="${id}"]`);
        for(let disclosure=replacement?.closest('details');disclosure;disclosure=disclosure.parentElement?.closest('details'))disclosure.open=true;
        replacement?.focus({preventScroll:!catalog});
      });
    });
  }

  function bindActions(root: HTMLElement): void {
    bindRecipePins(root);
    listen('destroy-ship',()=>{
      if(game.authorizeDestruction()) { input.reset(); playUiCue(audio,'confirm'); syncScreen(); }
    });
    listen('recover',()=>location.reload());
    listen('start',()=>{
      const offered=game.status==='dead'||game.status==='complete'?secondary?.debriefLiaison(game,fieldRecord,fieldChange):undefined, recruited=offered&&unlockedLiaison(offered)?offered:undefined;
      if(recruited){selectedLiaison=recruited;try{storage?.setItem(LIAISON_KEY,recruited);}catch{}}
      difficultyOpen=true;syncScreen(true);el(recruited?`liaison-${recruited}`:`difficulty-${selectedDifficulty}`)?.focus();
    });
    listen('difficulty-back',()=>{difficultyOpen=false;syncScreen(true);el('start')?.focus();});
    listen('difficulty-begin',()=>{game.setDifficulty(selectedDifficulty);difficultyOpen=false;playUiCue(audio,'confirm');start(false,false,activeLiaison());});
    root.querySelectorAll<HTMLButtonElement>('[data-liaison]').forEach(button=>button.addEventListener('click',()=>{if(button.getAttribute('aria-disabled')==='true')return;selectedLiaison=button.dataset.liaison!;try{storage?.setItem(LIAISON_KEY,selectedLiaison);}catch{}syncScreen(true);}));
    root.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach(button=>button.addEventListener('click',()=>{selectedDifficulty=button.dataset.difficulty as typeof modes[number];try{storage?.setItem('containment.difficulty.v1',selectedDifficulty);}catch{}syncScreen(true);}));
    root.querySelectorAll<HTMLButtonElement>('[data-easier]').forEach(button=>button.addEventListener('click',()=>{pendingDifficulty=button.dataset.easier!;syncScreen(true);el('difficulty-confirm')?.focus();}));
    listen('difficulty-cancel',()=>{pendingDifficulty='';syncScreen(true);});
    listen('difficulty-confirm',()=>{game.setDifficulty(pendingDifficulty as typeof modes[number]);pendingDifficulty='';syncScreen(true);});
    listen('continue',()=>{playUiCue(audio,'confirm');start(true);});
    listen('settings',()=>{settingsOpen=!settingsOpen; creditsOpen=false; controlsOpen=false; playUiCue(audio,'tab'); syncScreen(true);if(settingsOpen)el('close-drawer')?.focus();});
    listen('menu-credits',()=>{creditsOpen=!creditsOpen; settingsOpen=false; controlsOpen=false; playUiCue(audio,'tab'); syncScreen(true);if(creditsOpen)el('close-drawer')?.focus();});
    listen('controls',()=>{controlsOpen=!controlsOpen;settingsOpen=false;creditsOpen=false;playUiCue(audio,'tab');syncScreen(true);if(controlsOpen)el('close-drawer')?.focus();});
    listen('close-drawer',closeDrawer);
    listen('graphics-continue',continueGraphics);
    listen('close-credits',()=>{creditsOpen=false; playUiCue(audio,'back'); syncScreen(true); el('overlay').querySelector<HTMLElement>('button#menu-credits')?.focus();});
    listen('resume',pause);
    listen('skip-clear-record',()=>{clearClosingLessons(game);dismissedRecord=`${game.expedition.run.seed}:${game.roomRevision}`;syncScreen(true);(root.querySelector<HTMLElement>(':is([data-mutation],#claim,#destroy-ship,[data-route]):not(:disabled)')??root.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();});
    listen('menu',()=>{
      game.menu(); pendingDifficulty=''; difficultyOpen=false; settingsOpen=false; creditsOpen=false; controlsOpen=false; pauseTab='resume';
      if(hasAudioDirector(audio as object)) {audio.setEnvironment(null);audio.resumeAll();audio.pauseMusic();}
      playUiCue(audio,'back');
      if(!hasAudioDirector(audio as object)) audio.pauseAll(); syncScreen(true);
    });
    listen('reroll',()=>{const index=[...root.querySelectorAll('[data-mutation]')].indexOf(document.activeElement!);
      if(!bonusPulse&&!pendingSignal&&!pendingHandling&&game.reroll()) {
        playUiCue(audio,'reroll');syncScreen(true);revealDraft();
        const card=root.querySelectorAll<HTMLButtonElement>('[data-mutation]')[index];
        (card&&!card.disabled?card:root.querySelector<HTMLButtonElement>('[data-mutation]:not(:disabled)'))?.focus({preventScroll:true});
      }});
    listen('retry-rig',()=>{playUiCue(audio,'confirm');start(false,true,activeLiaison());});
    listen('claim',()=>openReward());
    // Passing on a Cache takes the same path as an empty one: signal step, then the salvage receipt.
    listen('salvage',()=>{if(game.salvageValue>0)openReward();});
    root.querySelectorAll<HTMLButtonElement>('[data-mutation]').forEach(button=>button.addEventListener('click',()=>openReward(button.dataset.mutation)));
    listen('accept-contract',()=>{if(game.acceptContract()){syncScreen(true);el('overlay').querySelector<HTMLElement>('[data-route]')?.focus();}});
    root.querySelectorAll<HTMLButtonElement>('[data-purchase]').forEach(button=>button.addEventListener('click',()=>{
      const service=button.dataset.purchase as import('../../game/roguelike/economy').ServiceId;
      const purchased=game.purchaseService(service,button.dataset.augment);
      const installed=purchased&&(service==='rig-return'||service==='final-fitting');
      if(installed)claimFieldCard(button.dataset.augment);
      playUiCue(audio,purchased?'purchase':'denied');
      syncScreen();
      if(installed)root.querySelector<HTMLElement>('#claim')?.focus({preventScroll:true});
    }));
    root.querySelectorAll<HTMLButtonElement>('[data-route]').forEach(button=>button.addEventListener('click',()=>{
      if(button.getAttribute('aria-disabled')==='true')return;
      game.route(button.dataset.route!,button.dataset.detour as import('../../game/roguelike/economy').DetourChoice|undefined,button.dataset.augment); playUiCue(audio,'confirm'); syncScreen();
    }));
    root.querySelectorAll<HTMLButtonElement>('[data-inspect-route]').forEach(button=>button.addEventListener('click',()=>{
      selectedRoute=button.dataset.inspectRoute!;playUiCue(audio,'select');syncScreen(true);
    }));
    const weaponButtons = root.querySelectorAll<HTMLButtonElement>('.pause-weapon-picker [data-weapon]');
    for (const button of weaponButtons) {
      const inspect = () => {
        for (const option of weaponButtons) {
          option.setAttribute('aria-pressed', String(option === button));
          const detail = el(option.getAttribute('aria-controls')!);
          if (detail) detail.hidden = option !== button;
        }
      };
      button.addEventListener('focus', inspect);
      button.addEventListener('click', inspect);
    }
    root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(button=>button.addEventListener('click',()=>setPauseTab(button.dataset.tab as PauseTab,true)));
    root.querySelectorAll<HTMLElement>('.owned-boon').forEach(card=>{
      card.addEventListener('focus',()=>positionBuildTooltip(card));
      card.addEventListener('pointerenter',()=>positionBuildTooltip(card));
    });
    if (context.settings) context.settings.bind(root);
    else {
      el('quality')?.addEventListener('change',event=>{
        legacyQuality=(event.target as HTMLSelectElement).value==='low'?'low':'high';
        renderer.setQuality(legacyQuality);
      });
      el('master-volume')?.addEventListener('input',event=>{
        audioPreferences={...audioPreferences,master:(event.target as HTMLInputElement).valueAsNumber/100}; updateSound();
      });
      listen('sound',()=>{
        audioPreferences={...audioPreferences,muted:!audioPreferences.muted}; updateSound();
        if(!audioPreferences.muted) void audio.unlock();
      });
    }
  }

  function syncScreen(force = false): void {
    if(bonusPulse&&!context.graphicsLost())return;
    el('room-loading').hidden=game.status!=='playing'||!context.recovering();
    const phase=getUiPhase(game);
    if(phase==='rig-select'&&!context.graphicsLost()&&!recoveryPending&&game.chooseRig('breacher')) {syncScreen(true);return;}
    const status=game.status;
    const run=game.expedition.run;
    if(status==='dead'||status==='complete'){
      const id=fieldRunId();
      if(fieldRecorded!==id&&fieldRecord.lastRun!==id){
        refreshField();
        fieldRecorded=id;
        fieldChange=recordRunEnd(fieldRecord,{id,won:status==='complete',sector:game.node.depth+1,owned:game.expedition.build.mutations,triggers:game.combat.protocolTriggers});
        fieldRecord=fieldChange.record;
        saveFieldRecord(storage,fieldRecord);
      }
    }else if(status!=='menu')fieldChange=undefined;
    if(pendingSignal&&(status!=='reward'||pendingSignal.run!==run))pendingSignal=undefined;
    if(pendingHandling&&(status!=='reward'||pendingHandling.run!==run))pendingHandling=undefined;
    if(status==='reward'&&!pendingSignal&&!pendingHandling&&!bonusPulse&&!context.graphicsLost()){
      const held=game.pendingRewardChoice,key=held===null||held==='claim'?undefined:held;
      if(held){
        const offer=game.rewardOffers.find(card=>card.key===key), form=game.pendingRewardDecision??undefined;
        if(!form&&offer&&(offeredHandling(game.expedition.build,offer)||game.moduleHandling(offer.key)))pendingHandling={key:offer.key,run};
        else {
          const options=game.signalOptions(key);
          if(options.length>=2||game.hazardOptions(key).length)pendingSignal={key,options,form,run};
        }
      }
    }
    if (context.graphicsLost() && !recoveryPending) {
      recoveryPending=true;recoveryStatus=status;
      recoveryFocus=(document.activeElement as HTMLElement|null)?.id??'';
      input.reset();
    }
    // Restoration never dismisses this gate or changes the current choice.
    const graphicsBlocked=context.graphicsLost()||recoveryPending;
    const blocked=status!=='playing'||graphicsBlocked;
    if(routeNode!==game.node.id) {routeNode=game.node.id;selectedRoute=game.node.next[0]??'';}
    const saved=status==='menu'&&game.canContinue?loadCheckpoint(storage):null;
    const savedNode=saved?generateRun(saved.run.seed,saved.run.version,saved.run.roomOrder).nodes.find(node=>node.id===saved.run.currentNodeId):null;
    const continuation=saved&&savedNode?{rig:'Marine',sector:savedNode.depth+1,total:runLength(saved.run.version),boons:saved.build.mutations.length,phase:saved.run.phase}:null;
    // Snapshot values appear in the key only on their relevant screen, never at combat frequency.
    const key=JSON.stringify([status,phase,game.node.id,difficultyOpen,pendingDifficulty,selectedDifficulty,game.difficulty,settingsOpen,creditsOpen,controlsOpen,pauseTab,selectedRoute,continuation,
      game.checkpointStatus,game.checkpointWarning,game.checkpointNote,context.graphicsLost(),recoveryPending,graphicsBlocked?context.recovering():false,
      blocked?game.storyStatus:null,status==='menu'?game.canContinue:null,
      blocked?game.combat.snapshot.credits:0,status==='reward'?game.combat.snapshot:null,blocked?run.draftRoll:0,run.bonusDraft,blocked?run.recipePin:null,
      blocked?game.expedition.build.mutations:[],status==='reward'?game.expedition.build.handlingVariants:null,status==='paused'?game.expedition.build:null,
      status==='complete'||status==='dead'?getRunStats(game):null]);
    if(!force&&key===screenKey) return;
    screenKey=key;
    if(status!==previousStatus||blocked) confirmation.clear();
    const isMenu=status==='menu';
    document.body.dataset.state=status;
    el('hud').hidden=isMenu;
    el('signature').hidden=!isMenu;
    el('shade').classList.toggle('visible',blocked);
    el('overlay').className=isMenu&&!graphicsBlocked&&!difficultyOpen?'menu-overlay':'modal-overlay';
    const root=el('overlay');
    if(status==='reward'&&run.bonusDraft&&!graphicsBlocked)root.dataset.rewardBonus='true';
    else{delete root.dataset.rewardBonus;if(!run.bonusDraft)installedBonus=undefined;}
    for (const id of ['hud','world','signature']) {
      const background=el(id);
      if (!background) continue;
      background.inert=blocked;
      if(blocked) background.setAttribute('aria-hidden','true');else background.removeAttribute('aria-hidden');
    }
    root.setAttribute('role',blocked?'dialog':'presentation');
    if(blocked) root.setAttribute('aria-modal','true');else root.removeAttribute('aria-modal');
    root.setAttribute('aria-label',graphicsBlocked?'Graphics recovery':difficultyOpen?'Difficulty selection':isMenu?'Main menu':`${status} expedition screen`);
    if(!blocked) {root.innerHTML='';if(!hasAudioDirector(audio as object)) audio.resumeAll();previousStatus=status;return;}
    input.reset();
    if(!isMenu&&!hasAudioDirector(audio as object)) audio.pauseAll();
    const settings = () => context.settings?.render()??legacySettings();
    if(!isMenu&&!graphicsBlocked&&!secondary) {
      root.innerHTML=systemScreen('Preparing interface','Loading expedition controls…');
      secondaryLoad??=import('./templates').then(module=>{secondary=module;syncScreen(true);}).catch(()=>{
        root.innerHTML=systemScreen('Interface interrupted','Reload to restore your last checkpoint.',{id:'recover',label:'Reload game'});bindActions(root);
      });
      return;
    }
    if (stationSession!==game.sessionCards) {
      stationSession=game.sessionCards;
      shownStationLinks.clear();
      stationOfferState=game.expedition.run.phase==='starting-boon'?'unseen':'unknown';
    }
    if (!graphicsBlocked&&status==='reward') for(const offer of game.rewardOffers)
      if(offer.station&&isStationLinkId(offer.station))shownStationLinks.add(offer.station);
    let html: string;
    if(graphicsBlocked) {
      const restoring=context.graphicsLost()||context.recovering();
      html=`<section class="panel recovery-panel" aria-labelledby="recovery-title"><h2 id="recovery-title">${restoring?'Restoring graphics…':'Graphics Restored'}</h2><p role="status">${restoring?'Your expedition is on hold. Wait for graphics to return, or reload your last checkpoint.':'Your expedition is still on hold. Continue when you are ready.'}</p><button id="graphics-continue" class="primary" ${restoring?'disabled':''}>${recoveryStatus==='paused'||recoveryStatus==='playing'?'Return to pause':'Continue'}</button><button id="recover" class="secondary">Reload game</button></section>`;
    }
    else if(difficultyOpen) html=difficultyCards();
    else if(isMenu) html=titleScreen(game,settingsOpen?settings():'',settingsOpen,creditsOpen,controlsOpen,continuation,fieldRecord);
    else if(status==='paused') html=secondary!.pauseScreen(game,pauseTab,pauseTab==='settings'?settings():'',context.graphicsLost());
    else if(status==='reward') html=(game.rewardOffers.length||game.node.reward==='upgrade'||game.node.reward==='rare-upgrade')?secondary!.draftScreen(game,installedBonus?.node===game.node.id?installedBonus.offer:undefined,fieldRecord):secondary!.shopScreen(game);
    else if(status==='route') html=game.node.templateId==='manual-control-chamber'?secondary!.destroyScreen():secondary!.routeScreen(game,selectedRoute);
    else html=secondary!.resultsScreen(game,fieldRecord,fieldChange,stationOfferState,shownStationLinks);
    if (status === 'paused' && pauseTab === 'settings' && !graphicsBlocked) {
      const index=modes.indexOf(game.difficulty);
      const controls=`<aside class="pause-difficulty"><b>Difficulty: ${game.difficulty}</b>${pendingDifficulty?`<p>Change to ${pendingDifficulty==='story'?'Story':'Standard'}? You cannot raise difficulty during this expedition.</p><button id="difficulty-confirm" class="secondary">Confirm easier mode</button><button id="difficulty-cancel" class="secondary">Cancel</button>`:modes.slice(0,index).map(mode=>`<button class="secondary" data-easier="${mode}">Change to ${mode==='story'?'Story':'Standard'}</button>`).join('')}</aside>`;
      html=html.replace('<footer class="pause-footer">',controls+'<footer class="pause-footer">');
    }
    if (dismissedRecord !== `${run.seed}:${game.roomRevision}` && !graphicsBlocked) {
      const record = clearRoomRecord(game);
      if (record) html = html.replace(/(<section[^>]*>)/, '$1' + record);
    }
    if(!graphicsBlocked&&recipeReceipt?.revision===game.roomRevision&&(status==='route'||status==='reward'||status==='complete')) {
      html=html.replace(/(<section[^>]*>)/,`$1<p class="division-comms recipe-complete-receipt" data-logistics="${recipeReceipt.logistics}" role="status"><b>Recipe complete</b> · ${escapeHtml(recipeReceipt.name)} taken.</p>`);
    }
    if(game.checkpointWarning&&status!=='paused') html=html.replace(/<\/(main|section)>$/,`<p class="save-note" role="status">${escapeHtml(game.checkpointWarning)}</p></$1>`);
    const active=document.activeElement as HTMLElement|null;
    const focusId=root.contains(active)?active?.id:'';
    const resultExpanded=status===previousStatus&&!!root.querySelector<HTMLDetailsElement>('.result-details')?.open;
    root.innerHTML=html;
    revealTitleLayers(root);
    if(resultExpanded) root.querySelector<HTMLDetailsElement>('.result-details')?.setAttribute('open','');
    bindActions(root);
    if(!graphicsBlocked&&pendingSignal) showSignals(root);
    const focusReplacement=focusId?root.querySelector<HTMLElement>(`[id="${focusId}"]`):null;
    if(!graphicsBlocked&&pendingSignal) root.querySelector<HTMLElement>('[data-signal]')?.focus({preventScroll:true});
    else if(!graphicsBlocked&&pendingHandling) showHandling(root);
    else if(status==='dead'&&status!==previousStatus&&!graphicsBlocked) (root.querySelector<HTMLElement>('#start.primary')??root.querySelector<HTMLElement>('#retry-rig'))?.focus({preventScroll:true});
    else if(focusReplacement instanceof HTMLButtonElement&&focusReplacement.disabled&&focusId?.startsWith('purchase-')) (root.querySelector<HTMLElement>('[data-purchase]:not(:disabled)')??root.querySelector<HTMLElement>('#claim'))?.focus({preventScroll:true});
    else if(focusReplacement) focusReplacement.focus({preventScroll:true});
    else if(status!==previousStatus||graphicsBlocked||run.bonusDraft) {
      // A held fire key must never activate a newly arrived choice or restart.
      // Keyboard users can deliberately Tab to a native action or use its number key.
      if(['reward','route','dead','complete'].includes(status)) {
        const panel=root.firstElementChild as HTMLElement|null;
        if(panel) {panel.tabIndex=-1;panel.focus({preventScroll:true});}
      } else {
        root.querySelector<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]')?.focus({preventScroll:true});
      }
    }
    if(status!==previousStatus&&status==='reward'&&game.rewardOffers.length) revealDraft();
    previousStatus=status;
  }

  function onKeyDown(event: KeyboardEvent): void {
    if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey) return;
    const target=event.target as HTMLElement|null;
    const root=el('overlay');
    if(!root.children.length) return;
    const status=document.body.dataset.state;
    if(event.key==='Tab') {
      const focusable=[...root.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]), a[href], input:not(:disabled), select:not(:disabled), summary, [tabindex="0"]')].filter(node=>!node.closest('[inert]')&&node.getClientRects().length>0);
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey&&(document.activeElement===first||!root.contains(document.activeElement))) {event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&(document.activeElement===last||!root.contains(document.activeElement))) {event.preventDefault();first?.focus();}
      return;
    }
    // Repeated Tab must remain contained; only action shortcuts reject repeats.
    if(event.repeat) {
      if((status==='dead'||status==='reward')&&(event.key==='Enter'||event.key===' ')||status==='reward'&&(/^[1-4rx]$/i.test(event.key)||/^Digit[1-4]$/.test(event.code)||event.code==='KeyR'||event.code==='KeyX')) event.preventDefault();
      return;
    }
    if(context.graphicsLost()||recoveryPending) {
      if(event.key==='Escape') {event.preventDefault();el('recover')?.focus();}
      return;
    }
    if(status==='reward'&&pendingHandling) {
      const buttons=[...root.querySelectorAll<HTMLButtonElement>('[data-handling], [data-handling-back]')];
      const details=[...root.querySelectorAll<HTMLElement>('[data-handling-detail]')];
      const open=details.find(detail=>!detail.hidden);
      const detailIndex=details.findIndex(detail=>detail.contains(target));
      const close=()=>{
        if(detailIndex>=0)buttons[detailIndex]?.focus({preventScroll:true});
        for(const detail of details)detail.hidden=true;
        for(const button of buttons)if(button.dataset.handling)button.setAttribute('aria-expanded','false');
      };
      const index=detailIndex>=0?detailIndex:buttons.indexOf(target as HTMLButtonElement);
      const digit=/^Digit[1-4]$/.test(event.code)?event.code.slice(-1):event.key;
      if(event.key==='Escape'){event.preventDefault();if(open)close();else buttons.at(-1)?.click();}
      else if(event.code==='KeyI'||event.key.toLowerCase()==='i'){
        event.preventDefault();
        const detail=details[index];
        close();
        if(detail&&detail!==open){detail.hidden=false;buttons[index].setAttribute('aria-expanded','true');detail.scrollIntoView({block:'nearest'});}
      }else if(['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(event.key)&&!target?.closest('.handling-inspect')){
        event.preventDefault();
        const step=event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1;
        buttons[(index+step+buttons.length)%buttons.length]?.focus();
      }else if(/^[1-3]$/.test(digit)){event.preventDefault();buttons.filter(button=>button.dataset.handling)[Number(digit)-1]?.click();}
      return;
    }
    if(status==='reward'&&pendingSignal) {
      if(event.key==='Escape'||event.key==='Backspace') {event.preventDefault();backFromSignal();}
      else {const digit=/^Digit[1-4]$/.test(event.code)?event.code.slice(-1):event.key;
        if(/^[1-4]$/.test(digit)){event.preventDefault();const index=Number(digit)-1;root.querySelectorAll<HTMLButtonElement>(index<2?'[data-signal]:not([data-hazard])':'[data-signal][data-hazard]')[index%2]?.click();}}
      return;
    }
    if(event.key==='Escape') {
      if(difficultyOpen) {event.preventDefault();difficultyOpen=false;syncScreen(true);el('start')?.focus();}
      else if(status==='menu'&&(settingsOpen||creditsOpen||controlsOpen)) {event.preventDefault();closeDrawer();}
      else if(status==='paused') {event.preventDefault();pause();}
      // Mandatory draft/route decisions stay pending. Escape returns focus to
      // the screen heading instead of committing or destroying run progress.
      else if(status!=='menu') {event.preventDefault();const panel=root.firstElementChild as HTMLElement|null;if(panel){panel.tabIndex=-1;panel.focus();}}
      return;
    }
    if(target?.matches('input, select, textarea, [contenteditable="true"]')) return;
    // Match gameplay's physical letter/digit bindings across keyboard layouts.
    const shortcut=event.code ? /^Digit[1-9]$/.test(event.code) ? event.code.slice(-1) : event.code==='KeyR' ? 'r' : event.code==='KeyX' ? 'x' : '' : event.key.toLowerCase();
    if(target?.getAttribute('role')==='tab'&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {
      event.preventDefault();
      const tabs: PauseTab[]=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-pause-tab]'), button => button.dataset.pauseTab as PauseTab);
      const index=event.key==='Home'?0:event.key==='End'?tabs.length-1:(tabs.indexOf(pauseTab)+(event.key==='ArrowRight'?1:tabs.length-1))%tabs.length;
      setPauseTab(tabs[index],true); return;
    }
    if (status === 'paused' && pauseTab === 'weapons') {
      const buttons = [...root.querySelectorAll<HTMLButtonElement>('.pause-weapon-picker [data-weapon]')];
      const index = buttons.findIndex(button => button.getAttribute('aria-pressed') === 'true');
      const direction = ['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : ['ArrowRight','ArrowDown'].includes(event.key) ? 1 : 0;
      const next = /^[1-5]$/.test(shortcut) ? buttons[Number(shortcut) - 1]
        : direction ? buttons[(index + direction + buttons.length) % buttons.length] : undefined;
      if (next) { event.preventDefault(); next.focus(); return; }
    }
    const salvage=root.querySelector<HTMLButtonElement>('.draft-panel #claim');
    if(status==='reward'&&salvage&&(shortcut==='1'||event.key==='Enter'&&!target?.closest('button, a, summary'))) {
      event.preventDefault();salvage.click();return;
    }
    if(status==='reward'&&/^[1-3]$/.test(shortcut)) {
      const choice=root.querySelectorAll<HTMLButtonElement>('[data-mutation]')[Number(shortcut)-1];
      if(choice) {event.preventDefault();choice.click();}
    } else if(status==='reward'&&shortcut==='r') {
      const reroll=root.querySelector<HTMLButtonElement>('#reroll:not(:disabled)');
      if(reroll) {event.preventDefault();reroll.click();}
    } else if(status==='reward'&&shortcut==='x') {
      const pass=root.querySelector<HTMLButtonElement>('#salvage');
      if(pass) {event.preventDefault();pass.click();}
    } else if(status==='route'&&root.querySelector('[data-route]')) {
      if(/^[1-9]$/.test(shortcut)) {
        const prepared=root.querySelectorAll<HTMLButtonElement>('[data-route]')[Number(shortcut)-1];
        if(prepared?.dataset.detour){event.preventDefault();prepared.click();return;}
        const id=game.node.next[Number(shortcut)-1];
        if(id) {event.preventDefault();game.route(id);playUiCue(audio,'confirm');syncScreen();}
      } else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) {
        event.preventDefault();
        const preparations=[...root.querySelectorAll<HTMLButtonElement>('[data-route][data-detour]')];
        if(preparations.length){const current=preparations.indexOf(document.activeElement as HTMLButtonElement),step=event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1;preparations[(current+step+preparations.length)%preparations.length].focus();return;}
        const index=game.node.next.indexOf(selectedRoute),delta=event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1;
        selectedRoute=game.node.next[(index+delta+game.node.next.length)%game.node.next.length];
        playUiCue(audio,'select');syncScreen(true);
        root.querySelector<HTMLButtonElement>(`.route-option[data-route="${selectedRoute}"],.deck-node[data-inspect-route="${selectedRoute}"]`)?.focus();
      } else if(event.key==='Enter'&&target?.closest('[data-inspect-route]')) {
        event.preventDefault();root.querySelector<HTMLButtonElement>('[data-route]')?.click();
      }

    }
  }
  const onPointerMove=(event:PointerEvent)=>{
    if(document.body.dataset.state!=='menu'||motion.matches||settingsOpen||creditsOpen||controlsOpen) return;
    const title=el('overlay').querySelector<HTMLElement>('.title-screen');
    title?.style.setProperty('--parallax-x',`${(event.clientX/innerWidth-.5)*10}px`);
    title?.style.setProperty('--parallax-y',`${(event.clientY/innerHeight-.5)*7}px`);
  };
  const onResize=()=>{const active=document.activeElement;if(active instanceof HTMLElement&&active.matches('.owned-boon')) positionBuildTooltip(active);};
  let mouseSequenceStep: string | undefined;
  const onAction=(event:MouseEvent)=>{
    // The overlay survives step replacement, so it can consume a native multi-click
    // even if the second click lands on a completely different button.
    if(event.detail>0){
      const step=el('overlay').querySelector<HTMLElement>('[data-reward-step]')?.dataset.rewardStep;
      if(event.detail>1&&step!==mouseSequenceStep&&(step||mouseSequenceStep)){
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if(event.detail===1)mouseSequenceStep=step;
    }
    if((context.graphicsLost()||recoveryPending)&&!(event.target as HTMLElement).closest('#recover,#graphics-continue')) {event.preventDefault();event.stopImmediatePropagation();}
  };
  el('overlay').addEventListener('click',onAction,true);
  // A second-recipe detail floats over the cards: when it would run past the visible panel, it opens the other way.
  const onToggle=(event:Event)=>{
    const details=event.target;
    if(!(details instanceof HTMLDetailsElement)||!details.open||!details.matches('.capstone-also'))return;
    const body=details.lastElementChild,panel=(details.closest('#pause-tabpanel')??details.closest('.panel'))?.getBoundingClientRect();
    if(!(body instanceof HTMLElement)||!panel)return;
    const top=Math.max(0,panel.top),bottom=Math.min(window.innerHeight,panel.bottom),up=details.dataset.open==='up',rect=body.getBoundingClientRect();
    if(!up&&rect.bottom>bottom)details.dataset.open='up';
    else if(up&&rect.top<top)delete details.dataset.open;
  };
  el('overlay').addEventListener('toggle',onToggle,true);
  const onStorage=(event:StorageEvent)=>{
    // A record deleted in another tab is gone here too; only the expedition this tab is playing stays.
    if(!fieldSeeded&&(event.key===null||event.key===FIELD_RECORD_KEY&&event.newValue===null)){const {active}=fieldRecord;fieldRecord={...loadFieldRecord(null),...(active?{active}:{})};fieldChange=undefined;}
    else if(event.key===FIELD_RECORD_KEY)refreshField();
    if(event.key===null||event.key===LIAISON_KEY||event.key===FIELD_RECORD_KEY){try{selectedLiaison=unlockedLiaison(storage?.getItem(LIAISON_KEY))??'none';}catch{}}
    // An open debrief reads the record for its goal and its restart button: redraw it too, so the label and what it opens stay the same.
    if(game.status==='menu'||game.status==='dead'||game.status==='complete')syncScreen(true);
  };
  window.addEventListener('storage',onStorage);
  window.addEventListener('resize',onResize);
  document.addEventListener('keydown',onKeyDown);
  document.addEventListener('pointermove',onPointerMove);
  return {
    syncScreen,
    beginFieldRun() {
      const seed=fieldSeed(), id=`${seed}:${crypto.randomUUID?.()??Date.now().toString(36)}`;
      refreshField();
      fieldRecord={...fieldRecord,active:{seed,id}};
      delete fieldRecord.pending;
      fieldChange=undefined;
      saveFieldRecord(storage,fieldRecord);
    },
    seedFieldRecord(record:FieldRecord) {fieldSeeded=true;fieldRecord=loadFieldRecord({getItem:()=>JSON.stringify(record)});fieldChange=undefined;syncScreen(true);},
    continueFailed() {
      const notice=el('application-notice');
      if(notice) {notice.hidden=false;notice.className='ui-toast';notice.textContent='Checkpoint unavailable. It may have changed in another tab. Start a new expedition.';}
      syncScreen(true);el('start')?.focus();
    },
    get graphicsBlocked() {return context.graphicsLost()||recoveryPending;},
    resetSettings() {const notice=el('application-notice');if(notice)notice.hidden=true;settingsOpen=false;creditsOpen=false;controlsOpen=false;pauseTab='resume';context.settings?.reset?.();},
    get quality() {return context.settings?.quality??legacyQuality;},
    dispose() {window.clearTimeout(revealTimer);if(emptySlotCues.get(game)===emptySlotCue) emptySlotCues.delete(game);disposeBoonInspection();window.removeEventListener('storage',onStorage);el('overlay').removeEventListener('toggle',onToggle,true);el('overlay').removeEventListener('click',onAction,true);window.removeEventListener('resize',onResize);document.removeEventListener('keydown',onKeyDown);document.removeEventListener('pointermove',onPointerMove);},
  };
}

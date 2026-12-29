import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Crosshair, Gauge, LayoutGrid, Pencil, Plus, Search, Shield, Swords, Trash2, X } from 'lucide-react';
import { toID } from '@smogon/calc';
import { loadChampionsDescriptions } from '../../data/championsDescriptions';
import { loadChampionsSpreads, loadRawDocument, loadScopeMoveUsage, loadStandings, loadUsageReport } from '../../data/reportDataClient';
import { spreadStats } from '../../data/championsSpreads';
import {
  buildTeamCatalog, exportShowdown, generation, getMemberStats, getWorstMatchups, importTeams, makeMember, makeScoutedOpponent, makeTeam, makeTransferredMember, matchupOpponentLimit, maxPerStat, maxPoints, moveOptions,
  natures, readLibrary, statLabels, storageKey, teamBackup, teamCoverage, totalPoints, writeLibrary,
} from '../../data/teamBuilder';
import { getPokemonSprite, getTypeIcon } from '../../utils/assets';
import { formatPascalCase, formatScopeLabel } from '../../utils/format';
import { ChampionsDescription } from '../common/ChampionsDescription';
import { SpreadOrigin } from '../common/SetTransferActions';
import { readSetTransfer, resolveTransferScope } from '../../data/setTransfer';
import { useViewParams } from '../../hooks/useViewParams';
import { useMetaScope } from '../../hooks/MetaScopeContext';
import { TeamSpeedBenchmark } from './TeamSpeedBenchmark';
import { TeamDamageBenchmark } from './TeamDamageBenchmark';
import { TeamMatchupPrep } from './TeamMatchupPrep';
import { cleanPrepPlans, makePrepPlan, prepStandingKey, readStandingReference, resolvePrepStanding } from '../../data/matchupPrep';

async function loadCatalog(scope, scopes) {
  const descriptionsRequest = loadChampionsDescriptions();
  const full = scopes.find((entry) => entry.id === 'full') ?? scope;
  const [learnsets, usage, itemUsage, moveUsage, spreads, pokemon, mega, descriptions] = await Promise.all([
    loadRawDocument('champions_learnsets'), loadUsageReport(scope, 'pokemon', { separateMegas: true }),
    loadUsageReport(full, 'items'), loadScopeMoveUsage(scope).catch(() => null),
    loadChampionsSpreads(scope).catch(() => null), loadRawDocument('pokemon_stats'), loadRawDocument('champions_mega_metadata'),
    descriptionsRequest,
  ]);
  return {
    ...buildTeamCatalog({ learnsets, usage, itemUsage, moveUsage,
      spreads, pokemonStats: { ...pokemon, mega }, metaScope: scope }),
    scopes,
    moveStats: descriptions?.moveStats,
  };
}

function initialLibrary() {
  try {
    const saved = readLibrary(window.localStorage);
    if (saved) return saved;
  } catch {
    const team = makeTeam();
    return { teams: [team], active: team.id, storageBlocked: true };
  }
  const team = makeTeam();
  return { teams: [team], active: team.id };
}

function TypeIcon({ type }) {
  return <img className="tb-type" src={getTypeIcon(type)} alt={type} title={type} />;
}

function Sprite({ species }) {
  const src = getPokemonSprite(species?.showdownName) ?? getPokemonSprite(species?.report?.id);
  return src ? <img className="tb-sprite" src={src} alt="" loading="lazy" /> : <span className="tb-sprite" aria-hidden="true" />;
}

function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="tb-dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) { const r = event.currentTarget.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose(); } }}>
      <header><h2>{title}</h2><button type="button" className="tb-icon" title="Close" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
      {children}
    </dialog>
  );
}

function pokemonMatches(catalog, occupied, query) {
  const search = toID(query);
  return catalog.species.filter((species) => !occupied.has(species.speciesClauseId)
    && (!search || toID(species.name).includes(search) || species.id.includes(search)));
}

function PokemonPicker({ catalog, occupied, onPick, onClose }) {
  const [query, setQuery] = useState('');
  const matches = pokemonMatches(catalog, occupied, query);
  return <Dialog title="Choose a Pokemon" onClose={onClose}>
    <label className="tb-search"><Search size={16} /><input type="search" autoFocus aria-label="Search Pokemon" placeholder="Search Pokemon" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="tb-pokemon-results">
      {matches.map((species) => <button key={species.id} type="button" onClick={() => onPick(species)}>
        <Sprite species={species} /><strong>{species.name}</strong><span className="tb-types">{species.types.map((type) => <TypeIcon key={type} type={type} />)}</span>
        {species.report?.usagePercent != null ? <small>{species.report.usagePercent.toFixed(1)}%</small> : null}
      </button>)}
      {!matches.length && <p className="tb-muted">No Pokemon found.</p>}
    </div>
  </Dialog>;
}

function SlotPokemonField({ catalog, occupied, selectedId, selectedName, onPick }) {
  const id = useId();
  const listId = `${id}-options`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const matches = open ? pokemonMatches(catalog, occupied, query) : [];
  const activeOption = matches[activeIndex];
  const activeId = activeOption ? `${listId}-${activeOption.id}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  function close() {
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  }

  function pick(option) {
    close();
    if (option.id !== selectedId) onPick(option);
  }

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      const count = open ? matches.length : pokemonMatches(catalog, occupied, '').length;
      if (!count) return;
      setActiveIndex(event.key === 'ArrowDown' ? Math.min(activeIndex + 1, count - 1)
        : activeIndex < 0 ? count - 1 : Math.max(0, activeIndex - 1));
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      const option = activeOption ?? (query && (matches.find(({ id, name }) => [id, toID(name)].includes(toID(query)))
        ?? (matches.length === 1 ? matches[0] : null)));
      if (option) pick(option);
    }
  }

  return <div className="tb-field tb-slot-picker">
    <label htmlFor={id}>Pokemon</label>
    <div className="tb-slot-picker__input">
      <input id={id} role="combobox" aria-autocomplete="list" aria-controls={open ? listId : undefined}
        aria-activedescendant={activeId} aria-expanded={open} value={open ? query : selectedName}
        autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="Search Pokemon"
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={close} onKeyDown={handleKeyDown}
        onChange={(event) => { setOpen(true); setQuery(event.target.value); setActiveIndex(-1); }} />
      <ChevronDown size={16} aria-hidden="true" />
    </div>
    {open && <div className="tb-slot-picker__results">
      <ul className="tb-slot-picker__options" id={listId} role="listbox" aria-label="Pokemon">
        {matches.map((option, index) => <li id={`${listId}-${option.id}`} key={option.id} role="option"
          aria-selected={option.id === selectedId} data-active={activeIndex === index || undefined}
          onMouseDown={(event) => event.preventDefault()} onClick={() => pick(option)}>
          <Sprite species={option} /><strong>{option.name}</strong>
          {option.id === selectedId && <Check size={16} aria-hidden="true" />}
        </li>)}
      </ul>
      {!matches.length && <p className="tb-muted" role="status">No Pokemon found.</p>}
    </div>}
  </div>;
}

function NicknameDialog({ nickname, speciesName, onClose, onSave }) {
  const [value, setValue] = useState(nickname);

  return <Dialog title="Edit nickname" onClose={onClose}>
    <form className="tb-nickname" onSubmit={(event) => { event.preventDefault(); onSave(value.trim()); }}>
      <label className="tb-field">Nickname
        <input autoFocus value={value} maxLength={32} placeholder={speciesName} onChange={(event) => setValue(event.target.value)} />
      </label>
      <div className="tb-actions">
        <button type="button" className="tb-button" onClick={onClose}>Cancel</button>
        <button type="submit" className="tb-button tb-primary">Save</button>
      </div>
    </form>
  </Dialog>;
}

function TransferDialog({ mode, team, teams, catalog, onClose, onImport }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [format, setFormat] = useState(team.slots.some(Boolean) ? 'showdown' : 'team');
  const importing = mode === 'import';
  const output = importing ? '' : format === 'showdown' ? exportShowdown(team, catalog) : teamBackup(format === 'all' ? teams : [team]);
  const filename = `${format === 'all' ? 'vgc-pranksters-teams' : team.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'team'}.${format === 'showdown' ? 'txt' : 'json'}`;

  function submit(event) {
    event.preventDefault();
    try { onImport(importTeams(value, catalog)); }
    catch (err) { setError(err instanceof SyntaxError ? 'This JSON file could not be read.' : err.message); }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([output], { type: format === 'showdown' ? 'text/plain' : 'application/json' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: filename });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <Dialog title={importing ? 'Import teams' : 'Export teams'} onClose={onClose}>
    <form className="tb-transfer" onSubmit={submit}>
      {importing ? <label className="tb-field">Team file<input type="file" accept=".json,.txt,text/plain,application/json" onChange={async (event) => {
        const file = event.target.files[0];
        if (!file) return;
        if (file.size > 2_000_000) { setError('Choose a file up to 2 MB.'); return; }
        try { setValue(await file.text()); setError(''); } catch { setError('This file could not be read.'); }
      }} /></label> : <label className="tb-field">Format<select value={format} onChange={(event) => { setFormat(event.target.value); setCopied(false); }}>
        <option value="showdown" disabled={!team.slots.some(Boolean)}>Showdown text</option><option value="team">Current team (.json)</option><option value="all">All saved teams (.json)</option>
      </select></label>}
      <label className="tb-field">{importing ? 'Showdown text or JSON' : 'Team export'}
        <textarea autoFocus={importing} rows={9} readOnly={!importing} value={importing ? value : output} onChange={(event) => { setValue(event.target.value); setError(''); }} />
      </label>
      {error && <p className="tb-error" role="alert">{error}</p>}
      <div className="tb-actions">
        {importing ? <button className="tb-button tb-primary" type="submit"><ArrowUpFromLine size={16} />Import</button> : <>
          <button className="tb-button" type="button" onClick={async () => {
            try { await navigator.clipboard.writeText(output); setCopied(true); setError(''); }
            catch { setError('Clipboard unavailable. Select the text or download the file.'); }
          }}><Copy size={16} />{copied ? 'Copied' : 'Copy'}</button>
          <button className="tb-button tb-primary" type="button" onClick={download}><ArrowDownToLine size={16} />Download</button>
        </>}
      </div>
    </form>
  </Dialog>;
}

function FieldSelect({ label, value, options, onChange, empty = 'None', disabled }) {
  return <label className="tb-field">{label}<select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
    <option value="">{empty}</option>
    {value && !options.includes(value) && <option value={value}>{value} (unavailable)</option>}
    {options.map((option) => <option key={option} value={option}>{option}</option>)}
  </select></label>;
}

function AddSetDialog({ library, member, catalog, onClose, onAdd }) {
  const species = catalog.byId.get(member.species);
  const eligible = library.teams.filter((team) => team.slots.includes(null)
    && !team.slots.some((entry) => entry && catalog.byId.get(entry.species)?.speciesClauseId === species.speciesClauseId));
  const [teamId, setTeamId] = useState(() => eligible.find(({ id }) => id === library.active)?.id ?? eligible[0]?.id ?? '');
  return <Dialog title={`Add ${species.name} to Team Builder`} onClose={onClose}>
    <form className="tb-add-set" onSubmit={(event) => { event.preventDefault(); onAdd(teamId, member, species.name); }}>
      <SpreadOrigin origin={member.spreadOrigin} scope={member.spreadScope} />
      <label className="tb-field">Destination team<select value={teamId} onChange={(event) => setTeamId(event.target.value)}>
        {eligible.map((team) => <option key={team.id} value={team.id}>{team.name || 'Untitled Team'} ({team.slots.filter(Boolean).length}/6)</option>)}
        <option value="">New team</option>
      </select></label>
      <div className="tb-actions">
        <button className="tb-button" type="button" onClick={onClose}>Cancel</button>
        <button className="tb-button tb-primary" type="submit"><Plus size={16} aria-hidden="true" />Add Pokemon</button>
      </div>
    </form>
  </Dialog>;
}

function MemberEditor({ member, species, catalog, occupied, slot, onEdit, onPick, onEditNickname, onMove, onRemove, onBenchmark }) {
  const moves = useMemo(() => moveOptions(catalog, species), [catalog, species]);
  const points = totalPoints(member.points);
  const stats = getMemberStats(species, member);
  const nature = natures.find((entry) => entry.name === member.nature);
  const topItems = (species?.report?.topItems ?? []).map(({ item }) => catalog.items.find((name) => toID(name) === toID(item))).filter(Boolean);
  const items = species?.mega ? [species.mega.item] : [...new Set([...topItems, ...catalog.items])];
  const speciesName = species?.name ?? member.species;

  return <section className="tb-editor" aria-label="Pokemon set">
    <header className="tb-editor-head">
      <Sprite species={species} />
      <div>
        <small>Slot {slot + 1}</small>
        <div className="tb-editor-name">
          <h2>{member.nickname || speciesName}</h2>
          <button type="button" className="tb-icon tb-nickname-edit" title="Edit nickname" aria-label="Edit nickname" onClick={onEditNickname}><Pencil size={14} aria-hidden="true" /></button>
        </div>
        <span className="tb-types">{species?.types.map((type) => <TypeIcon key={type} type={type} />)}</span>
      </div>
      <div className="tb-actions tb-editor-actions">
        <button type="button" className="tb-icon" title="Move slot left" aria-label="Move slot left" disabled={slot === 0} onClick={() => onMove(-1)}><ChevronLeft size={17} /></button>
        <button type="button" className="tb-icon" title="Move slot right" aria-label="Move slot right" disabled={slot === 5} onClick={() => onMove(1)}><ChevronRight size={17} /></button>
        <button type="button" className="tb-icon tb-danger" title="Remove Pokemon" aria-label="Remove Pokemon" onClick={onRemove}><Trash2 size={16} /></button>
      </div>
    </header>
    <div className="tb-editor-fields">
      <SlotPokemonField catalog={catalog} occupied={occupied} selectedId={member.species} selectedName={speciesName} onPick={onPick} />
      <div className="tb-described-picker">
        <FieldSelect label={species?.mega ? 'Base ability' : 'Ability'} value={member.ability} options={species?.abilities ?? []} onChange={(ability) => onEdit({ ability })} />
        <ChampionsDescription kind="abilities" name={member.ability} label={member.ability} />
      </div>
      <div className="tb-described-picker">
        <FieldSelect label="Item" value={member.item} options={items} disabled={Boolean(species?.mega)} onChange={(item) => onEdit({ item })} />
        <ChampionsDescription kind="items" name={member.item} label={member.item} />
      </div>
      <FieldSelect label="Nature" value={member.nature} options={natures.map(({ name }) => name)} onChange={(nextNature) => onEdit({ nature: nextNature })} />
    </div>
    {species?.megaAbility && <p className="tb-mega-ability">Mega ability <ChampionsDescription kind="abilities" name={species.megaAbility}><strong>{species.megaAbility}</strong></ChampionsDescription></p>}
    <div className="tb-editor-section"><h3>Moves</h3>
      <div className="tb-editor-fields tb-moves">{member.moves.map((selected, index) => {
        const available = moves.filter((move) => move.name === selected || !member.moves.includes(move.name));
        const display = (popular) => available.filter((move) => Boolean(move.isPopular) === popular).map((move) => <option key={move.id} value={move.name}>{move.name}</option>);
        const id = toID(selected);
        const type = generation.moves.get(id)?.type;
        const [power, accuracy] = catalog.moveStats?.[id] ?? [];
        return <div key={index} className="tb-move">
          {type ? <TypeIcon type={type} /> : <span className="tb-type" aria-hidden="true" />}
          <select aria-label={`Move ${index + 1}`} value={selected} onChange={(event) => onEdit({ moves: member.moves.map((move, i) => i === index ? event.target.value : move) })}>
            <option value="">Move {index + 1}</option>
            {selected && !available.some((move) => move.name === selected) && <option value={selected}>{selected} (unavailable)</option>}
            {available.some((move) => move.isPopular) && <optgroup label="Most played">{display(true)}</optgroup>}
            <optgroup label="All other moves">{display(false)}</optgroup>
          </select>
          <div className="tb-move-stats">
            {selected && <>
              <span><abbr title="Base power">BP</abbr> <strong>{power || '\u2013'}</strong></span>
              <span><abbr title="Accuracy">Acc.</abbr> <strong>{accuracy === true ? 'No check' : accuracy == null ? '\u2013' : `${accuracy}%`}</strong></span>
              <ChampionsDescription kind="moves" name={selected} label={selected} />
            </>}
          </div>
        </div>;
      })}</div>
    </div>
    <div className="tb-editor-section"><header><h3 id="tb-stats-heading">Stats</h3><output aria-label="Stat points invested">{points} / {maxPoints}</output></header>
      <SpreadOrigin origin={member.spreadOrigin} scope={member.spreadScope} />
      <table className="tb-points" aria-labelledby="tb-stats-heading">
        <thead><tr><th scope="col">Stat</th><th scope="col">Champions Base</th><th scope="col">Stat Points</th><th scope="col">Total</th></tr></thead>
        <tbody>{spreadStats.map((stat, index) => <tr key={stat}>
          <th scope="row" className={nature?.plus !== nature?.minus ? nature?.plus === stat ? 'tb-positive' : nature?.minus === stat ? 'tb-negative' : '' : ''}>{statLabels[index]}</th>
          <td>{stats?.base[stat] ?? '\u2013'}</td>
          <td><select aria-label={`${statLabels[index]} stat points`} value={member.points[stat]} onChange={(event) => onEdit({ points: { ...member.points, [stat]: Number(event.target.value) } })}>
            {Array.from({ length: Math.min(maxPerStat, maxPoints - points + member.points[stat]) + 1 }, (_, value) => <option key={value} value={value}>{value}</option>)}
          </select></td>
          <td>{stats?.total[stat] ?? '\u2013'}</td>
        </tr>)}</tbody>
      </table>
      {species && <div className="tb-actions tb-speed-launch">
        {[['benchmark', 'Speed Benchmark', Gauge], ['damage-benchmark', 'KO & Survival Benchmark', Crosshair]].map(([id, label, Icon]) => (
          <button key={id} className="tb-button" type="button" aria-haspopup="dialog" onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true }); onBenchmark(id);
          }}><Icon size={16} aria-hidden="true" />{label}</button>
        ))}
      </div>}
    </div>
  </section>;
}

function Coverage({ slots, catalog }) {
  const [mode, setMode] = useState('defense');
  const data = useMemo(() => teamCoverage(slots, catalog), [slots, catalog]);
  return <section className="tb-coverage" aria-label="Type coverage">
    <header><h2><Shield size={16} />Type Coverage</h2></header>
    <div className="tb-segment" aria-label="Coverage mode">
      <button type="button" aria-pressed={mode === 'defense'} onClick={() => setMode('defense')}>Defense</button>
      <button type="button" aria-pressed={mode === 'offense'} onClick={() => setMode('offense')}>Offense</button>
    </div>
    <table><thead><tr><th scope="col">Type</th>{mode === 'defense' ? <><th scope="col">Weak</th><th scope="col">Resist / Immune</th></> : <th scope="col">Super Effective</th>}</tr></thead>
      <tbody>{data.map(({ name, weak, resist, hits }) => <tr key={name}><th scope="row"><span><TypeIcon type={name} />{name}</span></th>
        {mode === 'defense' ? <><td className={weak ? 'tb-negative' : ''}>{weak || '-'}</td><td className={resist ? 'tb-positive' : ''}>{resist || '-'}</td></> : <td className={hits ? 'tb-positive' : ''}>{hits || '-'}</td>}
      </tr>)}</tbody>
    </table>
  </section>;
}

const matchupPreviewSize = 8;

function MatchupValue({ value, incoming = false }) {
  const tone = value == null || value === 1 ? '' : (value > 1) === incoming ? 'tb-negative' : 'tb-positive';
  return <strong className={tone}>{value == null ? '\u2013' : `${value}\u00d7`}</strong>;
}

function WorstMatchups({ slots, catalog }) {
  const [expanded, setExpanded] = useState(false);
  const matchups = useMemo(() => getWorstMatchups(slots, catalog), [slots, catalog]);
  const visibleMatchups = expanded ? matchups : matchups.slice(0, matchupPreviewSize);
  const scope = catalog.metaScope;
  const scopeLabel = scope ? formatScopeLabel(scope) : '';

  return <section className="tb-coverage tb-matchups" aria-labelledby="tb-matchups-title">
    <header className="tb-matchups__head">
      <h2 id="tb-matchups-title"><Swords size={16} aria-hidden="true" />Worst Pokemon Matchups</h2>
      <small>Top {matchupOpponentLimit} by usage{scope ? ` / ${scopeLabel}` : ''}</small>
    </header>
    {visibleMatchups.length ? <ol className="tb-matchups__list">{visibleMatchups.map(({ species, types, moves, members, bestHit, weak }, index) => (
      <li key={species.id}>
        <details className="tb-matchup">
          <summary>
            <span className="tb-matchup__rank">{index + 1}</span>
            <Sprite species={species} />
            <span className="tb-matchup__identity"><strong>{species.name}</strong>
              <span className="tb-types">{types.map((type) => <TypeIcon key={type} type={formatPascalCase(type)} />)}</span>
            </span>
            <span className="tb-matchup__metric"><span>Best hit</span><MatchupValue value={bestHit} /></span>
            <span className="tb-matchup__metric"><span>Weak</span><strong className={weak ? 'tb-negative' : ''}>{weak}/{members.length}</strong></span>
            <ChevronDown size={15} className="tb-matchup__chevron" aria-hidden="true" />
          </summary>
          <div className="tb-matchup__detail">
            <h3>Attacks on top set</h3>
            <ul className="tb-matchup__moves">{moves.map(({ id, name, type }) => <li key={id}><TypeIcon type={formatPascalCase(type)} />{name}</li>)}</ul>
            <table aria-label={`Team matchup against ${species.name}`}>
              <thead><tr><th scope="col">Your team</th><th scope="col">Best hit</th><th scope="col">Max taken</th></tr></thead>
              <tbody>{members.map(({ species: teammate, name, outgoing, incoming }, i) => (
                <tr key={`${teammate.id}-${i}`}><th scope="row">{name}</th><td><MatchupValue value={outgoing} /></td><td><MatchupValue value={incoming} incoming /></td></tr>
              ))}</tbody>
            </table>
          </div>
        </details>
      </li>
    ))}</ol> : <p className="tb-muted">No unfavorable type matchups found among the top {matchupOpponentLimit}.</p>}
    {matchups.length > matchupPreviewSize && <button className="tb-button tb-matchups__more" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Show fewer' : `Show all ${matchups.length}`}<ChevronDown size={15} aria-hidden="true" />
    </button>}
  </section>;
}

export function TeamBuilderView() {
  const { params, updateParams } = useViewParams();
  const { activeScope, scopes, error: scopeError } = useMetaScope();
  const rawTransfer = params.get('set');
  const scout = params.get('scout');
  const isPrep = params.get('view') === 'prep' || Boolean(scout);
  const [library, setLibrary] = useState(initialLibrary);
  const [storageError, setStorageError] = useState(false);
  const [report, setReport] = useState(null);
  const catalog = report?.scope === activeScope ? report?.catalog : null;
  const catalogError = scopeError || (report?.scope === activeScope && report?.error);
  const [slot, setSlot] = useState(0);
  const [dialog, setDialog] = useState('');
  const [transferResult, setTransferResult] = useState(null);
  const [scoutError, setScoutError] = useState(null);
  const team = library.teams.find(({ id }) => id === library.active) ?? library.teams[0];
  const member = team.slots[slot];
  const species = catalog?.byId.get(member?.species);
  const filled = team.slots.filter(Boolean).length;

  useEffect(() => {
    if (!activeScope) return;
    let ignore = false;
    loadCatalog(activeScope, scopes).then((data) => { if (!ignore) setReport({ scope: activeScope, catalog: data }); })
      .catch(() => { if (!ignore) setReport({ scope: activeScope, error: true }); });
    return () => { ignore = true; };
  }, [activeScope, scopes]);

  useEffect(() => {
    if (!catalog || !rawTransfer) return;
    let ignored = false;
    const transfer = readSetTransfer(rawTransfer);
    const scope = transfer && (transfer.scope ? resolveTransferScope(scopes, transfer.scope) : activeScope);
    loadChampionsSpreads(scope).catch(() => null).then((reports) => {
      if (!ignored) setTransferResult({ raw: rawTransfer, member: transfer && makeTransferredMember(catalog, transfer, reports) });
    }).catch(() => { if (!ignored) setTransferResult({ raw: rawTransfer, member: null }); });
    return () => { ignored = true; };
  }, [activeScope, catalog, rawTransfer, scopes]);

  useEffect(() => {
    if (library.storageBlocked) return;
    try {
      writeLibrary(window.localStorage, library);
      setStorageError(false);
    } catch { setStorageError(true); }
  }, [library]);

  useEffect(() => {
    function readSavedTeams(event) {
      if (event.key !== storageKey || !event.newValue) return;
      try {
        const saved = readLibrary(window.localStorage);
        if (saved) setLibrary(saved);
      } catch { setStorageError(true); }
    }
    window.addEventListener('storage', readSavedTeams);
    return () => window.removeEventListener('storage', readSavedTeams);
  }, []);

  useEffect(() => {
    if (!catalog || !scout) return;
    let ignored = false;
    const reference = readStandingReference(scout);
    const applyScout = async () => {
      const report = reference && await loadStandings(reference.tournament);
      const standing = resolvePrepStanding(report?.standings, reference);
      const opponent = standing && makeScoutedOpponent(catalog, standing.team);
      if (ignored) return;
      if (!opponent?.length) { setScoutError(scout); return; }
      const source = { ...reference, event: report.tournament?.name, date: report.tournament?.date, format: report.tournament?.format };
      const plan = makePrepPlan({ title: formatPascalCase(reference.player).slice(0, 64), opponent, source });
      const sourceKey = prepStandingKey(source);
      setLibrary((state) => ({ ...state, teams: state.teams.map((entry) => {
        if (entry.id !== team.id) return entry;
        const plans = entry.plans ?? [];
        const existing = plans.find((saved) => prepStandingKey(saved.source) === sourceKey);
        return existing ? { ...entry, activePlan: existing.id } : { ...entry, plans: [...plans, plan], activePlan: plan.id };
      }) }));
      updateParams({ scout: null, view: 'prep' }, { replace: true });
    };
    applyScout().catch(() => { if (!ignored) setScoutError(scout); });
    return () => { ignored = true; };
  }, [catalog, scout, team.id, updateParams]);

  function editTeam(update) {
    setLibrary((state) => ({ ...state, teams: state.teams.map((entry) => entry.id === team.id ? { ...entry, ...update(entry) } : entry) }));
  }
  function writeSlot(next) { editTeam((entry) => {
    const slots = entry.slots.map((value, index) => index === slot ? next : value);
    return { slots, ...(entry.plans && { plans: cleanPrepPlans(entry.plans, slots) }) };
  }); }
  function addTeams(teams) {
    setLibrary((state) => ({ ...state, teams: [...state.teams, ...teams], active: teams[0].id }));
    setSlot(teams[0].slots.findIndex(Boolean) > -1 ? teams[0].slots.findIndex(Boolean) : 0);
    setDialog('');
  }
  const closeTransfer = () => updateParams({ set: null }, { replace: true });
  function addTransferredMember(teamId, entry, name) {
    const target = library.teams.find(({ id }) => id === teamId);
    const index = target?.slots.indexOf(null) ?? -1;
    if (index < 0) addTeams([makeTeam(`${name} Team`, [entry])]);
    else {
      setLibrary((state) => ({ ...state, active: teamId, teams: state.teams.map((team) => team.id === teamId
        ? { ...team, slots: team.slots.map((member, i) => i === index ? entry : member) } : team) }));
      setSlot(index);
    }
    updateParams({ set: null, view: null }, { replace: true });
  }
  function moveSlot(direction) {
    const target = slot + direction;
    editTeam((entry) => ({ slots: entry.slots.map((value, index) => index === target ? entry.slots[slot] : index === slot ? entry.slots[target] : value) }));
    setSlot(target);
  }
  function deleteTeam() {
    setLibrary((state) => {
      const remaining = state.teams.filter(({ id }) => id !== team.id);
      const teams = remaining.length ? remaining : [makeTeam()];
      return { ...state, teams, active: teams[0].id };
    });
    setSlot(0);
    setDialog('');
  }

  const occupied = new Set(team.slots.flatMap((entry, index) => entry && index !== slot ? [catalog?.byId.get(entry.species)?.speciesClauseId] : []));
  const repeatedItems = team.slots.filter((entry, index) => entry?.item && team.slots.findIndex((other) => toID(other?.item) === toID(entry.item)) !== index).map(({ item }) => item);
  const repeatedSpecies = catalog && new Set(team.slots.filter(Boolean).map((entry) => catalog.byId.get(entry.species)?.speciesClauseId ?? entry.species)).size < filled;

  return <section className="workspace team-builder" aria-labelledby="tb-title">
    <header className="tb-heading"><div><h1 id="tb-title"><LayoutGrid size={25} />Team Builder</h1><span>Champions Doubles{catalog?.metaScope?.format ? ` / Reg ${catalog.metaScope.format.toUpperCase()}` : ''}</span></div>
      <div className="tb-actions">
        <button type="button" className="tb-button" disabled={!catalog} onClick={() => setDialog('import')}><ArrowUpFromLine size={16} />Import</button>
        <button type="button" className="tb-button" disabled={!catalog} onClick={() => setDialog('export')}><ArrowDownToLine size={16} />Export</button>
        <button type="button" className="tb-button tb-primary" onClick={() => addTeams([makeTeam()])}><Plus size={17} />New Team</button>
      </div>
    </header>
    <div className="tb-library">
      <label className="tb-field">Saved teams<select value={team.id} onChange={(event) => { setLibrary({ ...library, active: event.target.value }); setSlot(0); }}>
        {library.teams.map(({ id, name, slots }) => <option value={id} key={id}>{name || 'Untitled Team'} ({slots.filter(Boolean).length}/6)</option>)}
      </select></label>
      <label className="tb-field">Team name<input value={team.name} onChange={(event) => editTeam(() => ({ name: event.target.value }))} maxLength={64} /></label>
      <div className="tb-actions">
        <button type="button" className="tb-icon" aria-label="Duplicate team" title="Duplicate team" onClick={() => addTeams([makeTeam(`${team.name.slice(0, 57)} (copy)`, team.slots)])}><Copy size={17} /></button>
        <button type="button" className="tb-icon tb-danger" aria-label="Delete team" title="Delete team" onClick={() => setDialog('delete')}><Trash2 size={17} /></button>
      </div>
    </div>
    <div className="tb-status" role="status">{library.storageBlocked || storageError ? <span className="tb-error">Local storage unavailable. Export to keep your changes.</span> : <><Check size={14} />Saved on this device</>}</div>
    <div className="tb-segment tb-view-switch" role="group" aria-label="Team Builder view">
      <button type="button" aria-pressed={!isPrep} onClick={() => updateParams({ view: null, scout: null })}>Roster</button>
      <button type="button" aria-pressed={isPrep} onClick={() => updateParams({ view: 'prep' })}>Matchup Prep</button>
    </div>
    {rawTransfer && transferResult?.raw === rawTransfer && !transferResult.member && <div className="set-transfer__warning" role="status">
      This set could not be loaded in Team Builder. <button className="tb-button" type="button" onClick={closeTransfer}>Dismiss</button>
    </div>}
    {isPrep ? <>
      {scout && <div className="set-transfer__warning" role="status">{scoutError === scout || catalogError ? <>Could not load this roster from standings.{' '}
        <button type="button" className="tb-button" onClick={() => updateParams({ scout: null, view: 'prep' }, { replace: true })}>Dismiss</button></> : 'Loading opponent from standings...'}</div>}
      {catalog ? <TeamMatchupPrep key={team.id} team={team} catalog={catalog} onEdit={editTeam} />
        : <p className="tb-muted" role="status">{catalogError ? 'Could not load the Champions roster. Refresh to try again.' : 'Loading Champions roster...'}</p>}
    </> : <>
    <section className="tb-roster" aria-label="Team roster"><header><h2>Roster</h2><span>{filled} / 6</span></header>
      <div className="tb-slots">{team.slots.map((entry, index) => {
        const found = catalog?.byId.get(entry?.species);
        return <button className="tb-slot" key={index} type="button" aria-pressed={index === slot} aria-label={`Slot ${index + 1}: ${found?.name ?? entry?.species ?? 'Add Pokemon'}`} onClick={() => { setSlot(index); if (!entry && catalog) setDialog('pokemon'); }}>
          <small>{index + 1}</small>{entry ? <><Sprite species={found} /><strong>{found?.name ?? entry.species}</strong></> : <><Plus size={21} /><strong>Add Pokemon</strong></>}
        </button>;
      })}</div>
      {(repeatedItems.length > 0 || repeatedSpecies) && <p className="tb-error">{repeatedSpecies ? 'Duplicate species. ' : ''}{repeatedItems.length ? `Duplicate held items: ${[...new Set(repeatedItems)].join(', ')}.` : ''}</p>}
    </section>
    {catalog ? <div className="tb-workbench">
      {member ? <MemberEditor key={`${team.id}-${slot}`} member={member} species={species} catalog={catalog} occupied={occupied} slot={slot}
        onEdit={(patch) => writeSlot({ ...member, ...patch, ...(member.spreadOrigin && (patch.points || (patch.nature && patch.nature !== member.nature)) && { spreadOrigin: 'edited' }) })} onPick={(entry) => writeSlot(makeMember(catalog, entry))}
        onEditNickname={() => setDialog('nickname')} onMove={moveSlot} onRemove={() => writeSlot(null)}
        onBenchmark={setDialog} /> : <section className="tb-editor tb-empty">
        <header><h2>Slot {slot + 1}</h2><button className="tb-button tb-primary" type="button" onClick={() => setDialog('pokemon')}><Plus size={16} />Add Pokemon</button></header>
        <h3>Popular picks</h3><div className="tb-quick-picks">{catalog.species.filter((entry) => !occupied.has(entry.speciesClauseId)).slice(0, 6).map((entry) =>
          <button key={entry.id} type="button" onClick={() => writeSlot(makeMember(catalog, entry))}><Sprite species={entry} /><strong>{entry.name}</strong></button>)}</div>
      </section>}
      {filled > 0 && <div className="tb-analysis">
        <WorstMatchups key={team.id} slots={team.slots} catalog={catalog} />
        <Coverage slots={team.slots} catalog={catalog} />
      </div>}
    </div> : <p className="tb-muted" role="status">{catalogError ? 'Could not load the Champions roster. Refresh to try again.' : 'Loading Champions roster...'}</p>}
    </>}
    {catalog && dialog === 'pokemon' && <PokemonPicker catalog={catalog} occupied={occupied} onClose={() => setDialog('')} onPick={(entry) => { writeSlot(makeMember(catalog, entry)); setDialog(''); }} />}
    {member && dialog === 'nickname' && <NicknameDialog nickname={member.nickname} speciesName={species?.name ?? member.species}
      onClose={() => setDialog('')} onSave={(nickname) => { writeSlot({ ...member, nickname }); setDialog(''); }} />}
    {species && dialog === 'benchmark' && <TeamSpeedBenchmark catalog={catalog} member={member} species={species} onClose={() => setDialog('')} />}
    {species && dialog === 'damage-benchmark' && <TeamDamageBenchmark catalog={catalog} member={member} species={species} onClose={() => setDialog('')} />}
    {catalog && ['import', 'export'].includes(dialog) && <TransferDialog mode={dialog} team={team} teams={library.teams} catalog={catalog} onClose={() => setDialog('')} onImport={addTeams} />}
    {dialog === 'delete' && <Dialog title="Delete team?" onClose={() => setDialog('')}><p className="tb-delete-name">{team.name || 'Untitled Team'}</p><div className="tb-actions"><button type="button" className="tb-button" onClick={() => setDialog('')}>Cancel</button><button type="button" className="tb-button tb-danger" onClick={deleteTeam}><Trash2 size={16} />Delete</button></div></Dialog>}
    {rawTransfer && transferResult?.raw === rawTransfer && transferResult.member && <AddSetDialog key={rawTransfer}
      catalog={catalog} library={library} member={transferResult.member} onClose={closeTransfer} onAdd={addTransferredMember} />}
  </section>;
}

import { Briefcase, Calculator, CalendarDays, Gauge, Grid3X3, LayoutGrid, ListOrdered, Sparkles, Swords, Trophy, UsersRound } from 'lucide-react';
import { PokeballIcon } from '../components/icons/PokeballIcon';
import { TypeCheckIcon } from '../components/icons/TypeCheckIcon';

export const categoryConfig = {
  pokemon: {
    label: 'Pokemon',
    icon: Sparkles,
    navIcon: PokeballIcon,
    dataKey: 'pokemon',
    empty: 'No Pokemon found',
  },
  items: {
    label: 'Items',
    icon: Briefcase,
    navIcon: Briefcase,
    dataKey: 'items',
    empty: 'No items found',
  },
  moves: {
    label: 'Attacks',
    icon: Swords,
    dataKey: 'moves',
    empty: 'No attacks found',
  },
  players: {
    label: 'Prankster ELO',
    icon: Trophy,
    dataKey: 'players',
    empty: 'No players found',
  },
  'speed-check': {
    label: 'Speed Check!',
    icon: Gauge,
    dataKey: 'speed-check',
    empty: 'No speed checks found',
  },
  'type-check': {
    label: 'Type Check!',
    icon: Sparkles,
    navIcon: TypeCheckIcon,
    dataKey: 'type-check',
    empty: 'No type checks found',
  },
  tournaments: {
    label: 'Tournaments',
    icon: CalendarDays,
    dataKey: 'tournaments',
    empty: 'No tournaments found',
  },
  'damage-calc': {
    label: 'Damage Calc',
    icon: Calculator,
    dataKey: 'damage-calc',
    empty: 'No calculations found',
  },
  'type-chart': {
    label: 'Type Chart',
    icon: Grid3X3,
  },
  'speed-tiers': {
    label: 'Speed Tiers',
    icon: ListOrdered,
    dataKey: 'speed-tiers',
    empty: 'No speed tiers found',
  },
  'team-builder': {
    label: 'Team Builder',
    icon: LayoutGrid,
  },
  teams: {
    label: 'Meta Teams',
    icon: UsersRound,
    dataKey: 'teams',
    empty: 'No teams found',
  },
};

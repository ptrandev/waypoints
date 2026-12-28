// ChooseView.jsx — one area at a time, its candidates side by side. Keep the good ones and
// cut the rest, until the area is under the cap.

import { useMemo, useState } from 'react';
import {
  Box, Chip, FormControlLabel, Stack, Switch, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import AreaPicker from '../components/AreaPicker.jsx';
import CandidateList from '../components/CandidateList.jsx';
import { MapPane } from '../components/LaterParts.jsx';
import { byCategory } from '../lib/categories.js';
import { AREA_CAP, areaGroups, areaOf } from '../lib/tripModel.js';
import { CAN_EDIT } from '../lib/tripData.js';
import { useTrip } from '../store/TripContext.jsx';

const FOR_SCREEN_READERS = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' };

function countLabel({ rows, kept, cut }) {
  if (!rows.length) return `None left, ${cut} cut.`;
  const count = `${rows.length} ${rows.length === 1 ? 'place' : 'places'}, ${kept} kept.`;
  const over = rows.length - AREA_CAP;
  return over > 0 ? `${count} Cut ${over} more to reach the target of ${AREA_CAP}.` : count;
}

function CategoryFilter({ rows, selected, onPick }) {
  const sections = byCategory(rows);
  if (sections.length < 2) return null;
  const options = [
    { key: null, label: 'All', count: rows.length },
    ...sections.map(s => ({ key: s.category.key, label: s.category.label, count: s.rows.length })),
  ];
  return (
    <Box
      sx={{ display: 'flex', gap: 0.75, mx: -2, px: 2, flexWrap: { xs: 'nowrap', md: 'wrap' }, overflowX: { xs: 'auto', md: 'visible' }, '& > *': { flexShrink: 0 } }}
    >
      {options.map(o => (
        <Chip
          key={o.label}
          size="small"
          variant={selected === o.key ? 'filled' : 'outlined'}
          color={selected === o.key ? 'primary' : 'default'}
          label={`${o.label} ${o.count}`}
          aria-pressed={selected === o.key}
          onClick={() => onPick(o.key)}
          sx={{ height: { xs: 36, md: 28 }, borderRadius: 2 }}
        />
      ))}
    </Box>
  );
}

function AreaPanel({ group, rows, filters, compact, selectedId, onOpen }) {
  const { allRows, category, setCategory, showCut, setShowCut } = filters;
  return (
    <Box sx={{ overflow: 'auto', minWidth: 0 }}>
      <Stack useFlexGap spacing={1.25} sx={{ px: 2, pt: compact ? 1 : 2, pb: 1 }}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={2}>
          <Box>
            {/* On a small screen the picker right above already shows the name. */}
            <Typography variant="h1" sx={compact ? FOR_SCREEN_READERS : undefined}>{group.area.name}</Typography>
            <Typography variant="body2" color="text.secondary">{countLabel(group)}</Typography>
          </Box>
          {CAN_EDIT && (
            <FormControlLabel
              control={<Switch size="small" checked={showCut} onChange={e => setShowCut(e.target.checked)} />}
              label={<Typography variant="body2">Show cut places</Typography>}
              sx={{ mr: 0, flexShrink: 0 }}
            />
          )}
        </Stack>
        <CategoryFilter rows={allRows} selected={category} onPick={setCategory} />
      </Stack>
      <CandidateList rows={rows} isCut={showCut} selectedId={selectedId} onOpen={onOpen} />
    </Box>
  );
}

const areaIdOf = (trip, place) => areaOf(trip, place)?.id ?? `far-${place.city}`;

function rowsToShow({ model, archive, group, showCut }) {
  if (!group) return [];
  if (!showCut) return group.rows;
  const cut = archive.filter(p => areaIdOf(model.trip, p) === group.area.id);
  return areaGroups(model, cut)[0]?.rows ?? [];
}

// Every area with a candidate, in the order that the picker shows: city by city, the busiest
// first. An area whose places were all cut follows at the end of its city, because you can
// bring one back.
function allGroups(model, archive) {
  const live = areaGroups(model, model.candidates);
  const seen = new Set(live.map(g => g.area.id));
  const empty = areaGroups(model, archive).filter(g => !seen.has(g.area.id));
  const cities = model.trip.cities.map(c => c.id);
  const cityOrder = ({ area }) => (cities.includes(area.city) ? cities.indexOf(area.city) : cities.length);
  return [...live, ...empty.map(g => ({ area: g.area, rows: [], kept: 0, cut: g.rows.length }))]
    .sort((a, b) => cityOrder(a) - cityOrder(b));
}

function useChoices() {
  const { model, archive, url, navigate } = useTrip();
  const [picked, setCategory] = useState(null);
  const [showCut, setShowCut] = useState(false);
  const groups = useMemo(() => allGroups(model, archive), [model, archive]);
  const group = groups.find(g => g.area.id === url.area) ?? groups[0];
  const allRows = useMemo(() => rowsToShow({ model, archive, group, showCut }), [model, archive, group, showCut]);
  // The filter ends when its last place leaves the list.
  const category = allRows.some(r => r.place.category === picked) ? picked : null;
  const rows = useMemo(() => allRows.filter(r => !category || r.place.category === category), [allRows, category]);
  const pickArea = area => { setCategory(null); navigate({ area, place: null }); };
  return { groups, group, rows, pickArea, filters: { allRows, category, setCategory, showCut, setShowCut } };
}

function AreaMap({ group, rows }) {
  const { model, region, url, openPlace } = useTrip();
  const pins = useMemo(() => rows.map(r => r.place), [rows]);
  return (
    <MapPane
      city={model.trip.cities.find(c => c.id === group.area.city)}
      tileKeys={region.tileLayers}
      candidates={pins}
      selectedId={url.place}
      onSelect={openPlace}
      fitKey={group.area.id}
    />
  );
}

const LAYOUTS = {
  narrow: { gridTemplateColumns: '1fr', gridTemplateRows: 'auto 1fr' },
  wide: { gridTemplateColumns: '232px minmax(0, 1fr)' },
  withMap: { gridTemplateColumns: '232px minmax(0, 1fr) 32%' },
};

function useLayoutName() {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'));
  const withMap = useMediaQuery(theme.breakpoints.up('xl'));
  if (withMap) return 'withMap';
  return wide ? 'wide' : 'narrow';
}

export default function ChooseView() {
  const { model, url, openPlace } = useTrip();
  const { groups, group, rows, pickArea, filters } = useChoices();
  const layout = useLayoutName();
  if (!group) return <Typography sx={{ p: 3 }}>There are no candidates to choose from yet.</Typography>;

  const compact = layout === 'narrow';
  return (
    <Box sx={{ height: '100%', display: 'grid', gridTemplateRows: '1fr', ...LAYOUTS[layout] }}>
      <Box sx={{ minHeight: 0, display: 'grid', p: compact ? 2 : 0, pb: 0 }}>
        <AreaPicker
          groups={groups} cities={model.trip.cities} selected={group.area.id} compact={compact} onPick={pickArea}
        />
      </Box>
      <AreaPanel group={group} rows={rows} filters={filters} compact={compact} selectedId={url.place} onOpen={openPlace} />
      {layout === 'withMap' && <AreaMap group={group} rows={rows} />}
    </Box>
  );
}

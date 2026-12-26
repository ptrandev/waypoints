// AreaPicker.jsx — the areas of a trip and how many places each one still has, under the name
// of their city when the trip has more than one.

import { List, ListItemButton, ListItemText, ListSubheader, MenuItem, Select, Typography } from '@mui/material';

// Cities in trip order. A city that left the trip can still hold cut places, so it follows at
// the end under its id.
function byCity(groups, cities) {
  const known = new Set(cities.map(c => c.id));
  const left = [...new Set(groups.map(g => g.area.city))].filter(id => !known.has(id));
  return [...cities, ...left.map(id => ({ id, name: id }))]
    .map(city => ({ city, groups: groups.filter(g => g.area.city === city.id) }))
    .filter(section => section.groups.length);
}

function AreaSelect({ sections, selected, onPick }) {
  return (
    <Select fullWidth value={selected} onChange={e => onPick(e.target.value)} inputProps={{ 'aria-label': 'Area' }}>
      {sections.flatMap(({ city, groups }) => [
        sections.length > 1 && <ListSubheader key={city.id}>{city.name}</ListSubheader>,
        ...groups.map(g => <MenuItem key={g.area.id} value={g.area.id}>{g.area.name} ({g.rows.length})</MenuItem>),
      ])}
    </Select>
  );
}

export default function AreaPicker({ groups, cities, selected, compact, onPick }) {
  const sections = byCity(groups, cities);
  if (compact) return <AreaSelect sections={sections} selected={selected} onPick={onPick} />;
  return (
    <List component="nav" aria-label="Areas" sx={{ overflow: 'auto', borderRight: 1, borderColor: 'divider', px: 1 }}>
      {sections.flatMap(({ city, groups: areas }) => [
        sections.length > 1 && (
          <ListSubheader key={city.id} component="div" sx={{ bgcolor: 'background.default', lineHeight: '36px', px: 1.5 }}>{city.name}</ListSubheader>
        ),
        ...areas.map(g => (
          <ListItemButton key={g.area.id} selected={g.area.id === selected} onClick={() => onPick(g.area.id)} sx={{ px: 1.5, py: 0.5, gap: 1 }}>
            <ListItemText primary={g.area.name} primaryTypographyProps={{ variant: 'body2', fontWeight: g.area.id === selected ? 600 : 400 }} />
            <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>{g.rows.length}</Typography>
          </ListItemButton>
        )),
      ])}
    </List>
  );
}

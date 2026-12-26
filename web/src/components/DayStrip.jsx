// DayStrip.jsx — one button per day, across the top of Plan and Go. A trip with more than one
// city names the city in front of its days.

import { useEffect, useRef } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { dayOfMonth, stopCount, weekday } from '../lib/format.js';

function DayButton({ day, selected, isToday, onPick }) {
  const ref = useRef(null);
  useEffect(() => { if (selected) ref.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }, [selected]);
  return (
    <ButtonBase
      ref={ref}
      onClick={onPick}
      aria-current={selected ? 'date' : undefined}
      aria-label={`${weekday(day.date)} ${dayOfMonth(day.date)}, ${stopCount(day.stops.length)}`}
      sx={{
        flexShrink: 0, gap: 0.5, px: 1.25, minHeight: { xs: 44, md: 36 }, borderRadius: 2, fontSize: '0.875rem',
        bgcolor: selected ? 'primary.main' : 'transparent',
        color: selected ? 'primary.contrastText' : 'text.primary',
        '&:hover': { bgcolor: selected ? 'primary.main' : 'action.hover' },
      }}
    >
      <span>{isToday ? 'Today' : weekday(day.date)}</span>
      <Box component="span" sx={{ fontWeight: 700 }}>{dayOfMonth(day.date)}</Box>
    </ButtonBase>
  );
}

// Days in a row in the same city belong together.
function cityRuns(days) {
  const runs = [];
  for (const day of days) {
    const last = runs.at(-1);
    if (last?.city === day.city) last.days.push(day);
    else runs.push({ city: day.city, days: [day] });
  }
  return runs;
}

export default function DayStrip({ days, cities, selected, today, onPick }) {
  return (
    <Box component="nav" aria-label="Days" sx={{ display: 'flex', columnGap: 2.5, overflowX: 'auto', px: 2, py: 0.75, flexShrink: 0 }}>
      {cityRuns(days).map(run => (
        <Box key={run.days[0].date} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
          {cities.length > 1 && (
            <Typography variant="body2" color="text.secondary" sx={{ mr: 0.5 }}>
              {cities.find(c => c.id === run.city)?.name ?? run.city}
            </Typography>
          )}
          {run.days.map(day => (
            <DayButton
              key={day.date} day={day} selected={day.date === selected} isToday={day.date === today}
              onPick={() => onPick(day.date)}
            />
          ))}
        </Box>
      ))}
    </Box>
  );
}

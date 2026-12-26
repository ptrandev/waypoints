// Disclosure.jsx — a heading that opens and closes what is under it.

import { Box, ButtonBase, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

export default function Disclosure({ title, count, open, onToggle, children }) {
  return (
    <Box>
      <Typography variant="h3" component="h2">
        <ButtonBase
          aria-expanded={open}
          onClick={() => onToggle(!open)}
          sx={{
            width: '100%', minHeight: 44, justifyContent: 'space-between', font: 'inherit', textAlign: 'left',
            px: 1, mx: -1, boxSizing: 'content-box', borderRadius: 2, '&:hover': { bgcolor: 'action.hover' },
          }}
        >
          <span>
            {title}
            <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}> {count}</Box>
          </span>
          <ExpandMoreIcon sx={{ color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease-out' }} />
        </ButtonBase>
      </Typography>
      {open && <Box sx={{ pt: 0.5 }}>{children}</Box>}
    </Box>
  );
}

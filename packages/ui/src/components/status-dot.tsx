import { useState } from 'react';

import { type ConnectionInfo,connectionLabel } from '@/lib/connection';

const COLOR: Record<ConnectionInfo['state'], string> = {
  open: '#4a4',
  connecting: '#d9a441',
  down: '#d44'
};

/**
 * The connection dot in the header. Green/amber/red as before, except it now
 * says why: hover (or tap) for the reason, and on a wide header the reason sits
 * next to it while the socket is down, so a red dot is never a dead end.
 */
export function StatusDot({
  info,
  compact = false
}: {
  info: ConnectionInfo;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const label = connectionLabel(info);
  const down = info.state !== 'open';
  const showText = down && (open || !compact);

  return (
    <span className='flex min-w-0 items-center'>
      <button
        type='button'
        aria-label={label}
        title={label}
        onClick={() => setOpen((v) => !v)}
        className='grid size-11 shrink-0 place-items-center rounded-xl hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-accent'
      >
        <span aria-hidden='true' className='size-2.5 rounded-full' style={{ background: COLOR[info.state] }} />
      </button>
      {showText && (
        <span className='truncate text-xs' style={{ color: info.state === 'down' ? '#d47' : '#8a7', maxWidth: 460 }}>
          {label}
        </span>
      )}
    </span>
  );
}

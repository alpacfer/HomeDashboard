// The poster's departures, drawn: each direction a line on a transit map that
// runs off the right edge, a stop per departure in the next hour at the clock
// time it leaves. Line A is drawn the same way but shows only its rhythm. The
// stops come from lib/poster-transit.ts; colours are app/poster.css.

import { memo } from 'react';
import type { Beat, Stop } from '@/lib/poster-transit';

// Minute 0 sits just right of the line's label block; minute 60 ends 96 px
// short of the edge, so the last clock time never touches it.
const X0 = 626;
const PX_PER_MIN = 9.3;
const x = (minutes: number) => X0 + minutes * PX_PER_MIN;

const BADGE_X = 548;
const BADGE_W = 48;
const BAR_X = BADGE_X + BADGE_W;
const LABEL_X = 1250;

export type Direction = { key: string; destination: string; stops: Stop[] };
export type Route = { id: string; tone: string; rows: [number, number]; directions: [Direction, Direction] };

function StopMark({ stop, y }: { stop: Stop; y: number }) {
  const cx = x(stop.minutes);
  if (stop.cancelled) return <g className="stop is-cancelled">
    <circle className="ring" cx={cx} cy={y} r={10} />
    {stop.showLabel && <><text className="stop-time" x={cx} y={y + 40}>{stop.label}</text><rect className="strike" x={cx - 34} y={y + 28} width={68} height={4} /></>}
  </g>;
  if (stop.next) return <g className={'stop is-next' + (stop.late ? ' is-late' : '')}>
    <text className={'countdown' + (stop.late ? ' is-late' : '')} x={cx} y={y - 26}>{stop.late ? '+' + stop.late + ' min' : 'in ' + stop.countdown + ' min'}</text>
    <circle className="dot" cx={cx} cy={y} r={16} />
    <circle className="eye" cx={cx} cy={y} r={6} />
    <text className="stop-time" x={cx} y={y + 44}>{stop.label}</text>
  </g>;
  return <g className={'stop' + (stop.late ? ' is-late' : '')}>
    <circle className="ring" cx={cx} cy={y} r={10} />
    {stop.showLabel && <text className="stop-time" x={cx} y={y + 40}>{stop.label}</text>}
  </g>;
}

export const RouteLines = memo(function RouteLines({ route }: { route: Route }) {
  const [top, bottom] = route.rows;
  const y0 = top - 34;
  const y1 = bottom + 34;
  return <g className={'route ' + route.tone} aria-label={route.id}>
    <rect className="badge" x={BADGE_X} y={y0} width={BADGE_W} height={y1 - y0} />
    <text className="badge-text is-turned" transform={`translate(${BADGE_X + 39} ${(y0 + y1) / 2}) rotate(-90)`}>{route.id}</text>
    {route.directions.map((direction, index) => {
      const y = route.rows[index];
      return <g key={direction.key} className="direction">
        <rect className="bar" x={BAR_X} y={y - 6} width={1280 - BAR_X} height={12} />
        <text className="destination" x={LABEL_X} y={y - 28}>{direction.destination.toUpperCase() + ' →'}</text>
        {direction.stops.map(stop => <StopMark key={stop.id} stop={stop} y={y} />)}
      </g>;
    })}
  </g>;
});

// Line A: the same block, line and stops, with the headway where a
// destination would be and no clock times. Evenly spaced rings are the
// timetable running; a red ring is a train that is not coming.
export const TrainLine = memo(function TrainLine({ beats, headway, y }: { beats: Beat[]; headway: number | null; y: number }) {
  return <g className="route line-a" aria-label="A">
    <rect className="badge" x={BADGE_X} y={y - 34} width={BADGE_W} height={68} />
    <text className="badge-text is-letter" x={BADGE_X + BADGE_W / 2} y={y + 12}>A</text>
    <rect className="bar" x={BAR_X} y={y - 6} width={1280 - BAR_X} height={12} />
    {headway !== null && <text className="destination" x={LABEL_X} y={y - 28}>{'EVERY ' + headway + ' MIN'}</text>}
    {beats.map(beat => <circle key={beat.id} className={'ring' + (beat.cancelled ? ' is-cancelled' : '')} cx={x(beat.minutes)} cy={y} r={10} />)}
  </g>;
});

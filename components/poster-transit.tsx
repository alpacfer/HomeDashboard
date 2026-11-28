// The poster's departures, drawn: each direction a line on a transit map that
// runs off the right edge, a stop per departure in the next hour at the clock
// time it leaves. Line A is drawn the same way but shows only its rhythm.
// Where every mark and word goes is lib/poster-transit.ts, which also keeps
// them off each other; colours are app/poster.css.

import { memo } from 'react';
import { DOT_R, LINE, RING_R, type Beat, type Countdown, type Stop } from '@/lib/poster-transit';

const BAR_W = LINE.end - LINE.barX;

export type Direction = { key: string; destination: string; stops: Stop[]; countdown: Countdown | null };
export type Route = { id: string; tone: string; rows: [number, number]; directions: [Direction, Direction] };

function StopMark({ stop, y }: { stop: Stop; y: number }) {
  if (stop.cancelled) return <g className="stop is-cancelled">
    <circle className="ring" cx={stop.x} cy={y} r={RING_R} />
    {stop.showLabel && <><text className="stop-time" x={stop.labelX} y={y + 40}>{stop.label}</text><rect className="strike" x={stop.labelX - 34} y={y + 28} width={68} height={4} /></>}
  </g>;
  if (stop.next) return <g className={'stop is-next' + (stop.late ? ' is-late' : '')}>
    <circle className="dot" cx={stop.x} cy={y} r={DOT_R} />
    <circle className="eye" cx={stop.x} cy={y} r={6} />
    <text className="stop-time" x={stop.labelX} y={y + 44}>{stop.label}</text>
  </g>;
  return <g className={'stop' + (stop.late ? ' is-late' : '')}>
    <circle className="ring" cx={stop.x} cy={y} r={RING_R} />
    {stop.showLabel && <text className="stop-time" x={stop.labelX} y={y + 40}>{stop.label}</text>}
  </g>;
}

export const RouteLines = memo(function RouteLines({ route }: { route: Route }) {
  const [top, bottom] = route.rows;
  const y0 = top - 34;
  const y1 = bottom + 34;
  return <g className={'route ' + route.tone} aria-label={route.id}>
    <rect className="badge" x={LINE.badgeX} y={y0} width={LINE.badgeWidth} height={y1 - y0} />
    <text className="badge-text is-turned" transform={`translate(${LINE.badgeX + 39} ${(y0 + y1) / 2}) rotate(-90)`}>{route.id}</text>
    {route.directions.map((direction, index) => {
      const y = route.rows[index];
      return <g key={direction.key} className="direction">
        <rect className="bar" x={LINE.barX} y={y - 6} width={BAR_W} height={12} />
        <text className="destination" x={LINE.labelRight} y={y - 28}>{direction.destination}</text>
        {direction.countdown && <text className={'countdown' + (direction.countdown.late ? ' is-late' : '')} x={direction.countdown.x} y={y - 26}>{direction.countdown.text}</text>}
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
    <rect className="badge" x={LINE.badgeX} y={y - 34} width={LINE.badgeWidth} height={68} />
    <text className="badge-text is-letter" x={LINE.badgeX + LINE.badgeWidth / 2} y={y + 12}>A</text>
    <rect className="bar" x={LINE.barX} y={y - 6} width={BAR_W} height={12} />
    {headway !== null && <text className="destination" x={LINE.labelRight} y={y - 28}>{'EVERY ' + headway + ' MIN'}</text>}
    {beats.map(beat => <circle key={beat.id} className={'ring' + (beat.cancelled ? ' is-cancelled' : '')} cx={beat.x} cy={y} r={RING_R} />)}
  </g>;
});

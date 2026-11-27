// The poster's weather, drawn: the big disc with the clock on it, the hourly
// stations line and the week's lollipops. Every coordinate is in the poster's
// 1280 x 720 viewBox; every number that depends on the forecast comes from
// lib/poster-weather.ts. No hooks and no effects: the poster passes in what
// to draw, and these redraw only when it changes.

import { memo } from 'react';
import type { ConditionKind } from '@/lib/weather';
import type { HeroLayer, HeroSpec, Lollipop, Station } from '@/lib/poster-weather';
import { Diamond, Dome, Drop, HalfMoon, WeatherIcon } from './poster-shapes';

// The disc is fixed: centre and radius never change, so nothing around it
// ever reflows. It runs off the top-left corner on purpose.
const DISC = { cx: 200, cy: 210, r: 240 };

const DOTS = [[70, 300], [130, 350], [60, 410], [190, 300], [110, 460], [200, 410], [30, 360], [160, 250], [520, 300], [480, 250], [540, 360], [500, 400]];
const DROPS = [[86, 330, 22], [176, 404, 18], [486, 250, 16], [96, 476, 14]];
const DROPS_HEAVY = [[70, 320, 24], [160, 380, 22], [60, 450, 18], [480, 250, 20], [530, 330, 16], [200, 470, 16], [130, 270, 16]];
const DROPS_FEW = [[86, 330, 20], [176, 404, 16], [96, 476, 14]];
const DIAMONDS = [[80, 300, 24], [160, 360, 20], [60, 420, 18], [220, 300, 16], [130, 250, 14], [200, 420, 14], [30, 350, 12]];
const DIAMONDS_FEW = [[140, 290, 22], [60, 400, 18], [210, 330, 16]];
const FOG = [[262, 470], [300, 520], [338, 440], [376, 500]];
const STARS = [[492, 236, 12], [520, 30, 9], [452, 270, 7]];

function layer(name: HeroLayer) {
  switch (name) {
    case 'dome': return <Dome key={name} cx={430} base={450} r={120} className="c2" />;
    case 'domes': return <g key={name}><Dome cx={330} base={450} r={150} className="c2" /><Dome cx={450} base={450} r={100} className="c3" /></g>;
    case 'domes-dark': return <g key={name}><Dome cx={360} base={450} r={160} className="c4" /><Dome cx={440} base={450} r={110} className="c5" /></g>;
    case 'dome-dark': return <Dome key={name} cx={420} base={450} r={130} className="c5" />;
    case 'dome-darker': return <Dome key={name} cx={420} base={450} r={130} className="c6" />;
    case 'dome-pale': return <Dome key={name} cx={430} base={450} r={120} className="c1" />;
    case 'dots': return <g key={name}>{DOTS.map(([cx, cy]) => <circle key={cx + ':' + cy} className="rain" cx={cx} cy={cy} r={7} />)}</g>;
    case 'drops': return <g key={name}>{DROPS.map(([cx, cy, r]) => <Drop key={cx} cx={cx} cy={cy} r={r} className="rain" />)}</g>;
    case 'drops-heavy': return <g key={name}>{DROPS_HEAVY.map(([cx, cy, r]) => <Drop key={cx} cx={cx} cy={cy} r={r} tilt={15} className="rain-heavy" />)}</g>;
    case 'drops-few': return <g key={name}>{DROPS_FEW.map(([cx, cy, r]) => <Drop key={cx} cx={cx} cy={cy} r={r} className="rain" />)}</g>;
    case 'diamonds': return <g key={name}>{DIAMONDS.map(([cx, cy, size]) => <Diamond key={cx} cx={cx} cy={cy} size={size} className="snow" />)}</g>;
    case 'diamonds-few': return <g key={name}>{DIAMONDS_FEW.map(([cx, cy, size]) => <Diamond key={cx} cx={cx} cy={cy} size={size} className="snow" />)}</g>;
    // Fog is cut out of the disc in the paper's own colour, so the sun looks
    // wiped away in bands rather than covered.
    case 'fog': return <g key={name}>{FOG.map(([y, width]) => <rect key={y} className="paper" x={-10} y={y} width={width} height={14} />)}</g>;
    case 'moon': return <HalfMoon key={name} cx={470} cy={120} r={60} className="moon" />;
    case 'stars': return <g key={name}>{STARS.map(([cx, cy, size]) => <Diamond key={cx} cx={cx} cy={cy} size={size} className="moon" />)}</g>;
  }
}

export const Hero = memo(function Hero({ spec, time, date, temperature, tag, offline }: {
  spec: HeroSpec; time: string; date: string; temperature: string; tag: string[]; offline: boolean;
}) {
  // The tag grows with its text, at roughly one character in 22 px capitals.
  const tagWidth = Math.max(...tag.map(line => line.length), 4) * 14 + 32;
  const tagHeight = 40 + (tag.length - 1) * 30;
  // Two sibling groups, not one: the disc runs off the corner on purpose, and
  // a group holding both it and the clock would measure as text cut off by the
  // screen edge (npm run audit). The art carries no text; the text never
  // leaves the screen.
  const tone = 'hero disc-' + spec.disc + ' ink-' + spec.ink;
  return <>
  <g className={tone + ' hero-art'} aria-hidden="true">
    <circle className="hero-disc" cx={DISC.cx} cy={DISC.cy} r={DISC.r} />
    {spec.layers.map(layer)}
  </g>
  <g className={tone + ' hero-words'}>
    <text className="hero-time" x={40} y={190}>{time}</text>
    <text className="hero-date" x={46} y={232}>{date}</text>
    <text className="hero-temperature" x={250} y={440}>{temperature}</text>
    {tag.length > 0 && <g transform="rotate(-5 250 490)">
      <rect className="tag" x={250} y={466} width={tagWidth} height={tagHeight} />
      {tag.map((line, index) => <text key={index} className="tag-text" x={266} y={493 + index * 30}>{line}</text>)}
      {offline && <circle className="alert" cx={250 + tagWidth + 16} cy={486} r={6} />}
    </g>}
  </g>
  </>;
});

// The next eight hours as a line on a transit map: a stop per hour, the
// temperature inside it, the line rising with the temperature and turning
// navy after sunset.
const HOUR_X0 = 640;
const HOUR_STEP = 80;
const HOUR_FLOOR = 604;
const HOUR_RISE = 30;

export const Hours = memo(function Hours({ hours }: { hours: Station[] }) {
  if (!hours.length) return null;
  const x = (index: number) => HOUR_X0 + index * HOUR_STEP;
  const y = (station: Station) => HOUR_FLOOR - station.rise * HOUR_RISE;
  const tone = (station: Station) => station.night ? 'hour-night' : 'hour-day';
  const last = hours[hours.length - 1];
  return <g className="hours">
    {hours.slice(1).map((station, index) => <line key={station.timestamp} className={'hour-line ' + tone(station)}
      x1={x(index)} y1={y(hours[index])} x2={x(index + 1)} y2={y(station)} />)}
    <line className={'hour-line ' + tone(last)} x1={x(hours.length - 1)} y1={y(last)} x2={1240} y2={y(last)} />
    {hours.map((station, index) => <g key={station.timestamp}>
      <circle className={'hour-stop ' + tone(station)} cx={x(index)} cy={y(station)} r={21} />
      <text className="hour-temperature" x={x(index)} y={y(station) + 8}>{station.temperature}</text>
      {station.icon && <WeatherIcon kind={station.kind} night={station.night} x={x(index) - 20} y={632} size={40} />}
      <text className={'hour-label' + (index === 0 ? ' is-now' : '')} x={x(index)} y={704}>{station.label}</text>
    </g>)}
  </g>;
});

// The week as lollipops: the shape floats at the day's high on a scale the
// whole week shares, and its stick hangs to the low.
const WEEK_X0 = 64;
const WEEK_STEP = 64;
const WEEK_FLOOR = 668;
const WEEK_SPAN = 92;

function lollipopShape(kind: ConditionKind, cx: number, cy: number) {
  switch (kind) {
    case 'clear': return <circle className="pop-sun" cx={cx} cy={cy} r={21} />;
    case 'partly': return <><circle className="pop-sun" cx={cx + 14} cy={cy - 10} r={13} /><Dome cx={cx} base={cy + 16} r={23} className="pop-cloud" /></>;
    case 'cloudy': case 'fog': return <Dome cx={cx} base={cy + 16} r={23} className="pop-cloud" />;
    case 'overcast': return <Dome cx={cx} base={cy + 16} r={23} className="pop-cloud-dark" />;
    case 'snow': return <Diamond cx={cx} cy={cy} size={30} className="pop-snow" />;
    default: return <polygon className={'pop-' + kind} points={`${cx - 24},${cy - 20} ${cx + 24},${cy - 20} ${cx},${cy + 26}`} />;
  }
}

// Where the number sits inside each shape, and whether it is dark or light.
const NUMBER_DY: Partial<Record<ConditionKind, number>> = { partly: 12, cloudy: 12, fog: 12, overcast: 12, drizzle: -2, rain: -2, 'heavy-rain': -2, sleet: -2 };
const LIGHT_NUMBER: ConditionKind[] = ['rain', 'heavy-rain', 'overcast'];

export const Week = memo(function Week({ days }: { days: Lollipop[] }) {
  return <g className="week">
    {days.map((day, index) => {
      const cx = WEEK_X0 + index * WEEK_STEP;
      const top = WEEK_FLOOR - day.top * WEEK_SPAN;
      // The stick always clears the shape, so a day whose low is close to its
      // high still shows the low beside the stick and not under the shape.
      const low = Math.max(WEEK_FLOOR - day.bottom * WEEK_SPAN, top + 40);
      return <g key={day.date} className={'day kind-' + day.kind}>
        <rect className="stick" x={cx - 3} y={top} width={6} height={low - top} />
        <circle className="stick" cx={cx} cy={low} r={4} />
        <text className="day-low" x={cx + 8} y={low + 8}>{day.low + '°'}</text>
        {lollipopShape(day.kind, cx, top)}
        <text className={'day-high' + (LIGHT_NUMBER.includes(day.kind) ? ' on-dark' : '')} x={cx} y={top + (NUMBER_DY[day.kind] ?? 8)}>{day.high + '°'}</text>
        <text className="day-label" x={cx} y={704}>{day.label}</text>
      </g>;
    })}
  </g>;
});

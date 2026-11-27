// The poster's geometric vocabulary: a dome for cloud, a disc for the sun, a
// half disc for the moon, a teardrop for rain, a diamond for snow and stars.
// Every weather drawing on the poster, from the 48 px hourly icon to the
// 480 px disc, is built from these, so the small ones read as the big one in
// miniature. Colours are classes in app/poster.css.

import type { ConditionKind } from '@/lib/weather';
import { teardropPath } from '@/lib/poster-weather';

export function Dome({ cx, base, r, className }: { cx: number; base: number; r: number; className: string }) {
  return <path className={className} d={`M${cx - r} ${base} A${r} ${r} 0 0 1 ${cx + r} ${base} Z`} />;
}

// A half disc standing on its flat side: the moon, lit from the right.
export function HalfMoon({ cx, cy, r, className }: { cx: number; cy: number; r: number; className: string }) {
  return <path className={className} d={`M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx} ${cy + r} Z`} />;
}

export function Drop({ cx, cy, r, className, tilt = 0 }: { cx: number; cy: number; r: number; className: string; tilt?: number }) {
  return <path className={className} d={teardropPath(cx, cy, r)} transform={tilt ? `rotate(${tilt} ${cx} ${cy})` : undefined} />;
}

export function Diamond({ cx, cy, size, className }: { cx: number; cy: number; size: number; className: string }) {
  return <rect className={className} x={cx - size / 2} y={cy - size / 2} width={size} height={size} transform={`rotate(45 ${cx} ${cy})`} />;
}

// One hour's or one day's weather in a 96-unit square, scaled to `size`.
// `night` swaps the sun for the half moon where the sky is clear enough to
// show either.
export function WeatherIcon({ kind, night, x, y, size }: { kind: ConditionKind; night: boolean; x: number; y: number; size: number }) {
  return <g className="icon" transform={`translate(${x} ${y}) scale(${size / 96})`}>{iconBody(kind, night)}</g>;
}

function iconBody(kind: ConditionKind, night: boolean) {
  const raincloud = (tone: string) => <Dome cx={48} base={52} r={30} className={tone} />;
  switch (kind) {
    case 'clear':
      return night
        ? <><HalfMoon cx={52} cy={48} r={28} className="i-moon" /><Diamond cx={26} cy={30} size={9} className="i-moon" /><Diamond cx={32} cy={68} size={7} className="i-moon" /></>
        : <circle className="i-sun" cx={48} cy={48} r={30} />;
    case 'partly':
      return <>{night ? <HalfMoon cx={58} cy={38} r={20} className="i-moon" /> : <circle className="i-sun" cx={62} cy={40} r={22} />}<Dome cx={40} base={72} r={28} className="i-cloud" /></>;
    case 'cloudy':
      return <><Dome cx={62} base={60} r={22} className="i-cloud-dark" /><Dome cx={38} base={72} r={28} className="i-cloud" /></>;
    case 'overcast':
      return <><Dome cx={24} base={62} r={16} className="i-cloud-dark" /><Dome cx={72} base={62} r={16} className="i-cloud-dark" /><Dome cx={48} base={72} r={28} className="i-cloud" /></>;
    case 'fog':
      return <>{[[10, 28, 56], [24, 44, 56], [38, 60, 48]].map(([fx, fy, w]) => <rect key={fy} className="i-cloud" x={fx} y={fy} width={w} height={10} />)}</>;
    case 'drizzle':
      return <>{raincloud('i-cloud')}{[[32, 70], [48, 80], [64, 70]].map(([cx, cy]) => <circle key={cx} className="i-rain" cx={cx} cy={cy} r={5} />)}</>;
    case 'rain':
      return <>{raincloud('i-cloud')}<Drop cx={36} cy={80} r={7.5} className="i-rain" /><Drop cx={60} cy={80} r={7.5} className="i-rain" /></>;
    case 'heavy-rain':
      return <>{raincloud('i-cloud-dark')}<Drop cx={26} cy={80} r={7.5} className="i-rain" /><Drop cx={48} cy={80} r={7.5} className="i-rain" /><Drop cx={70} cy={80} r={7.5} className="i-rain" /></>;
    case 'sleet':
      return <>{raincloud('i-cloud')}<Drop cx={36} cy={80} r={7.5} className="i-rain" /><Diamond cx={62} cy={76} size={12} className="i-snow" /></>;
    case 'snow':
      return <>{raincloud('i-cloud')}<Diamond cx={34} cy={72} size={12} className="i-snow" /><Diamond cx={62} cy={72} size={12} className="i-snow" /><Diamond cx={48} cy={86} size={9} className="i-snow" /></>;
  }
}

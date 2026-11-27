'use client';

import { ICONS } from './condition-icons';
import { useWeekForecast } from './use-week-forecast';

export default function WeekStrip({ now }: { now: Date | null }) {
  const days = useWeekForecast(now);

  if (!days) return null;

  return <div className="week-strip" role="img"
    aria-label={'Next 7 days. ' + days.map(day => day.label + ' ' + day.kind.replace('-', ' ') + ', ' + Math.round(day.high) + ' to ' + Math.round(day.low) + ' degrees').join('. ')}>
    <div className="ribbon-heading" aria-hidden="true">
      <h2>Next 7 days</h2>
    </div>
    <ol className="week-days" aria-hidden="true">
      {days.map(day => {
        const Icon = ICONS[day.kind];
        return <li key={day.date} className={'week-day condition-' + day.kind}>
          <span className="week-name">{day.label}</span>
          <Icon strokeWidth={2.2} />
          <strong>{Math.round(day.high)}°</strong>
          <span className="week-low">{Math.round(day.low)}°</span>
        </li>;
      })}
    </ol>
  </div>;
}

import type { Metadata } from 'next';
import HomeTv from '@/components/home-tv';
import KeepAwake from '@/components/keep-awake';

export const metadata: Metadata = {
  title: 'Home TV',
  description: 'Time, weather and local departures, read by Ramona.',
};

// Home TV: the display before the level took the main address. Kept whole, and
// what npm run shot, audit and motion open unless told otherwise. See docs/HOME_TV.md.
export default function Tv() {
  return <>
    <KeepAwake />
    <HomeTv />
  </>;
}

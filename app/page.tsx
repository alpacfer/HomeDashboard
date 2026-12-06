import KeepAwake from '@/components/keep-awake';
import LevelGame from '@/components/level-game';

// The display: today as a platform game that plays itself. See docs/LEVEL.md.
// Home TV, which it replaced here in December 2026, is at /tv.
export default function Home() {
  return <>
    <KeepAwake />
    <LevelGame />
  </>;
}

import Scene from './Scene.tsx';
import Tool from './Tool.tsx';
import { SCENE_SENTENCE, facts, recorded, sceneRounds } from './facts.ts';

const CLIPS = [
  { level: 'loud', clip: '02', name: 'Wrong time' },
  { level: 'cafe', clip: '17', name: 'Lost number' },
  { level: 'cafe', clip: '01', name: 'All heard right' },
];

// Built once: the numbers and sound rows are read from files in the repo, not typed in.
export default function Page() {
  return (
    <>
      <Scene sentence={SCENE_SENTENCE} rounds={sceneRounds()} />
      <Tool recorded={recorded(CLIPS)} facts={facts()} />
    </>
  );
}

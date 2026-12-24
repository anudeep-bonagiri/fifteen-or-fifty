import Scene from './Scene.tsx';
import Tool from './Tool.tsx';
import { SCENE_SENTENCE, facts, recorded, sceneRounds } from './facts.ts';

const CLIPS = [
  { set: 'first', level: 'loud', clip: '03', name: 'Wrong gate', note: '' },
  { set: 'first', level: 'cafe', clip: '17', name: 'Too noisy', note: '' },
  { set: 'new', level: 'cafe', clip: '25', name: 'A miss', note: 'It printed 09:15 for nine fifty and scored it 0.92, so the page did not flag it. Tap the thin line and the speaker can still fix it.' },
] as const;

// Built once: the numbers and sound rows are read from files in the repo, not typed in.
export default function Page() {
  return (
    <>
      <Scene sentence={SCENE_SENTENCE} rounds={sceneRounds()} />
      <Tool recorded={recorded([...CLIPS])} facts={facts()} />
    </>
  );
}

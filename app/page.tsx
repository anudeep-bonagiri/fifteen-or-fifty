import Scene from './Scene.tsx';
import Tool from './Tool.tsx';
import { SCENE_SENTENCE, facts, recorded, sceneRounds } from './facts.ts';

// Built once: the numbers and sound rows are read from files in the repo, not typed in.
export default function Page() {
  return (
    <>
      <Scene sentence={SCENE_SENTENCE} rounds={sceneRounds()} />
      <Tool recorded={recorded(['02', '01', '05'])} facts={facts()} />
    </>
  );
}

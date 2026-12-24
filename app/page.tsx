import Scene from './Scene.tsx';
import Tool from './Tool.tsx';
import { SCENE_SENTENCE, facts, recorded, sceneRounds } from './facts.ts';

// Built once: the numbers and sound rows are read from files in the repo, not typed in.
export default function Page() {
  const f = facts();
  return (
    <>
      <Scene sentence={SCENE_SENTENCE} rounds={sceneRounds()} facts={f} />
      <Tool recorded={recorded(['01', '02', '05'])} facts={f} />
    </>
  );
}

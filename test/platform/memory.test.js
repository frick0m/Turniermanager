import { createMemoryPlatform } from '../../web/platform/memory.js';
import { defineContractTests } from './contract.js';

defineContractTests('memory', () => {
  const platform = createMemoryPlatform();
  return {
    platform,
    controls: {
      pickFile: (name, content) => platform.simulate.pickFile(name, content),
      pickMusicFolder: (name, tracks) => platform.simulate.pickMusicFolder(name, tracks),
      makeMusicFolderUnavailable: () => platform.simulate.makeMusicFolderUnavailable(),
      emitLifecycle: (event) => platform.simulate.lifecycle(event),
      emitAudioOutputChange: () => platform.simulate.audioOutputChange(),
    },
  };
});

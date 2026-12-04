import type { CompanionRequest } from '@workspace/video-project';
import { componentInstruction } from './component';
import { storyboardInstruction } from './storyboard';
import { voiceInstruction } from './voice';
export function instructionFor(request: CompanionRequest) {
  const task = {
    feedback:
      'Confirm the edit with the user and change only the selected text using feedback.',
    component: componentInstruction,
    storyboard: storyboardInstruction,
    voice: voiceInstruction,
    shorts:
      'Read the measured source and its transcript using source. Propose integer ranges of the source video using ranges. The user reviews and imports the selection in Shorts.',
  }[request.kind];
  return (
    'Use node scripts/local-studio.mjs companion action ' +
    request.id +
    ' read to read the current revision. Keep the base revision fixed and operate through this authorized local client. ' +
    task +
    ' Record the result using status. Acceptance into the queue does not authorize applying changes.'
  );
}

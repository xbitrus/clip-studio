import type { EngineId, EntryOf, Layer, Scene } from '@workspace/video-project';

const durationMs = 4000;
const canvas = { width: 1080, height: 1920, fps: 30 };

const common = {
  startMs: 0,
  endMs: durationMs,
  endAnchor: 'scene-end' as const,
  visible: true,
  zIndex: 0,
};
function headline(id: string, text: string): Scene {
  return {
    id,
    durationMs,
    layers: [
      {
        ...common,
        id: id + '-texto',
        type: 'text',
        text,
        box: { x: 84, y: 360, width: 912, height: 840 },
      },
    ],
  };
}
export function initialTemplates(engine: EngineId = 'remotion'): EntryOf<'template'>[] {
  const captions: Layer = {
    ...common,
    id: 'subtitulos',
    type: 'captions',
    box: { x: 0, y: 0, width: canvas.width, height: canvas.height },
    templateRef: { id: engine === 'hyperframes' ? 'subtitulo-hyperframes' : 'minimal', version: 1 },
    cues: [{ id: 'apertura', startMs: 0, endMs: durationMs, text: 'A story begins here.' }],
  };
  return [
    {
      kind: 'template',
      id: 'short-con-subtitulos',
      version: engine === 'remotion' ? 1 : 2,
      name: 'Short with captions',
      engine,
      assetIds: [],
      manifest: { version: 1, props: { subtitulo: { type: 'string' } } },
      structure: {
        version: 1,
        canvas,
        scenes: [{ id: 'primera', durationMs, layers: [captions] }],
        globalAudio: [],
        styleRef: null,
        slots: {
          subtitulo: {
            field: 'caption',
            sceneId: 'primera',
            layerId: captions.id,
            cueId: 'apertura',
          },
        },
      },
    },
    {
      kind: 'template',
      id: 'boletin-de-escenas',
      version: engine === 'remotion' ? 1 : 2,
      name: 'Scene bulletin',
      engine,
      assetIds: [],
      manifest: { version: 1, props: { titular: { type: 'string' }, detalle: { type: 'string' } } },
      structure: {
        version: 1,
        canvas,
        scenes: [
          headline('portada', 'Today’s news'),
          headline('desarrollo', 'What comes next'),
        ],
        globalAudio: [],
        styleRef: null,
        slots: {
          titular: { field: 'text', sceneId: 'portada', layerId: 'portada-texto' },
          detalle: { field: 'text', sceneId: 'desarrollo', layerId: 'desarrollo-texto' },
        },
      },
    },
  ];
}

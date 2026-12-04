// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LibraryEntrySchema } from '@workspace/video-project';
import { RangeEditor } from './range-editor';
import { useLibrary } from '@/features/studio-libraries/hooks/use-library';
vi.mock('@/features/studio-libraries/hooks/use-library', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/studio-libraries/hooks/use-library')>()),
  useLibrary: vi.fn(),
}));
afterEach(cleanup);
afterEach(() => localStorage.clear());
it('exports a valid clip with its chosen format and framing in local mode', () => {
  vi.mocked(useLibrary).mockReturnValue({ entries: [], loading: false, error: undefined });
  const exportClip = vi.fn();
  const create = vi.fn();
  render(
    <RangeEditor
      duration={120000}
      position={() => 0}
      create={create}
      busy={false}
      onExport={exportClip}
    />
  );
  fireEvent.change(screen.getByLabelText('Start'), { target: { value: '59.750' } });
  fireEvent.change(screen.getByLabelText('End'), { target: { value: '01:01.125' } });
  fireEvent.change(screen.getByLabelText('Format'), { target: { value: '1:1' } });
  fireEvent.change(screen.getByLabelText('Framing'), { target: { value: 'contain' } });
  fireEvent.click(screen.getByRole('button', { name: 'Export clip 1' }));
  expect(exportClip).toHaveBeenCalledWith(59750, 61125, '1:1', 'contain');
  expect(create).not.toHaveBeenCalled();
  expect(screen.getByText(/with your chosen on-video text/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('End'), { target: { value: '2:01' } });
  expect(
    (screen.getByRole('button', { name: 'Export clip 1' }) as HTMLButtonElement).disabled
  ).toBe(true);
});
it('offers an eligible structural template in Shorts and submits its exact pin', () => {
  const template = LibraryEntrySchema.parse({
    kind: 'template',
    id: 'vertical',
    name: 'Cápsula',
    version: 2,
    engine: 'remotion',
    assetIds: [],
    manifest: { version: 1, props: {} },
    structure: {
      version: 1,
      canvas: { width: 1080, height: 1920, fps: 30 },
      scenes: [{ id: 'intro', durationMs: 800, layers: [] }],
      globalAudio: [],
      styleRef: null,
      slots: {},
    },
  });
  vi.mocked(useLibrary).mockReturnValue({ entries: [template], loading: false, error: undefined });
  const create = vi.fn();
  render(<RangeEditor duration={800} position={() => 0} create={create} busy={false} />);
  const option = screen.getByRole('option', { name: 'Cápsula · v2' }) as HTMLOptionElement;
  fireEvent.change(option.parentElement!, { target: { value: option.value } });
  fireEvent.click(screen.getByRole('button', { name: 'Create project' }));
  expect(create.mock.calls[0]?.[3]).toEqual({ id: 'vertical', version: 2 });
});

it('submits seconds and timecodes in milliseconds and rejects invalid ranges', () => {
  vi.mocked(useLibrary).mockReturnValue({ entries: [], loading: false, error: undefined });
  const create = vi.fn();
  const preview = vi.fn();
  render(
    <RangeEditor
      duration={120000}
      position={() => 0}
      create={create}
      busy={false}
      onPreview={preview}
    />
  );
  fireEvent.change(screen.getByLabelText('Start'), { target: { value: '59.999' } });
  fireEvent.change(screen.getByLabelText('End'), { target: { value: '01:00.001' } });
  fireEvent.click(screen.getByRole('button', { name: 'Preview clip 1' }));
  expect(preview).toHaveBeenCalledWith(59999, 60001);
  fireEvent.click(screen.getByRole('button', { name: 'Create project' }));
  expect(create.mock.calls[0]?.[0]).toEqual([
    { startMs: 59999, endMs: 60001, crop: { fit: 'cover', focalPoint: { x: 0.5, y: 0.5 } } },
  ]);
  fireEvent.change(screen.getByLabelText('End'), { target: { value: '2:01' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create project' }));
  expect(screen.getByRole('alert').textContent).toContain('Check the times');
  expect(create).toHaveBeenCalledTimes(1);
});

it('converts previously saved millisecond ranges into readable timecodes', () => {
  vi.mocked(useLibrary).mockReturnValue({ entries: [], loading: false, error: undefined });
  localStorage.setItem(
    'saved',
    JSON.stringify({
      rows: [{ id: 'one', start: '59999', end: '60001' }],
      engine: 'remotion',
      ratio: '9:16',
      fit: 'cover',
      template: '',
    })
  );
  render(
    <RangeEditor
      duration={120000}
      position={() => 0}
      create={vi.fn()}
      busy={false}
      storageKey="saved"
    />
  );
  expect((screen.getByLabelText('Start') as HTMLInputElement).value).toBe('00:59.999');
  expect((screen.getByLabelText('End') as HTMLInputElement).value).toBe('01:00.001');
});

it('keeps invalid legacy draft values visible and prevents them from becoming valid seconds', () => {
  vi.mocked(useLibrary).mockReturnValue({ entries: [], loading: false, error: undefined });
  localStorage.setItem(
    'saved',
    JSON.stringify({
      rows: [
        { id: 'one', start: '', end: '1.5' },
        { id: 'two', start: '1:20', end: 'nope' },
      ],
      engine: 'remotion',
      ratio: '9:16',
      fit: 'cover',
      template: '',
    })
  );
  const create = vi.fn();
  render(
    <RangeEditor
      duration={120000}
      position={() => 0}
      create={create}
      busy={false}
      storageKey="saved"
      onPreview={vi.fn()}
    />
  );
  const starts = screen.getAllByLabelText('Start') as HTMLInputElement[];
  const ends = screen.getAllByLabelText('End') as HTMLInputElement[];
  expect(starts[0].value).toBe('');
  expect(ends[0].value).toBe('1.5 ms');
  expect(starts[1].value).toBe('1:20 ms');
  expect(ends[1].value).toBe('nope');
  expect(
    (screen.getByRole('button', { name: 'Preview clip 1' }) as HTMLButtonElement).disabled
  ).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Create 2 projects' }));
  expect(create).not.toHaveBeenCalled();
});

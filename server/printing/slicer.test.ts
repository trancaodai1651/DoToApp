import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { describe, it } from 'node:test';
import { buildSliceArgs, getSlicerStatus, normalizeExitCode, SliceJobManager, slicerCandidates } from './slicer';

describe('slicer sidecar', () => {
  it('thứ tự tìm executable: DOTO_SLICER_PATH → thư mục resource → đường dẫn cài đặt', () => {
    const c = slicerCandidates({ env: { DOTO_SLICER_PATH: '/x/bambu', DOTO_SLICER_RESOURCE_DIR: '/res' }, platform: 'darwin' });
    assert.equal(c[0], '/x/bambu');
    assert.equal(c[1], path.join('/res', 'bambu-slicer', 'BambuStudio.app', 'Contents', 'MacOS', 'BambuStudio'));
    assert.equal(c[2], '/Applications/DoTo Slicer.app/Contents/MacOS/BambuStudio');
    assert.equal(c[3], '/Applications/BambuStudio.app/Contents/MacOS/BambuStudio');
  });

  it('không tìm thấy → unavailable kèm hướng dẫn (không giả lập)', async () => {
    const s = await getSlicerStatus({ env: {}, platform: 'linux', exists: () => false });
    assert.equal(s.status, 'unavailable');
    assert.equal(s.executablePath, null);
    assert.ok(s.guidance.some((g) => g.includes('build-slicer.yml')));
    assert.equal(s.upstream.tag, 'v02.09.02.62');
  });

  it('có BambuStudio nhưng thiếu vendor Flashforge/Snapmaker → available_without_target_profiles', async () => {
    const s = await getSlicerStatus({ env: { DOTO_SLICER_PATH: '/opt/bs/bambu-studio' }, platform: 'linux', exists: (p) => p === '/opt/bs/bambu-studio' });
    assert.equal(s.status, 'available_without_target_profiles');
    const vendor = (v: string) => path.join('/opt/bs', 'resources', 'profiles', `${v}.json`);
    const onlyFlashforge = await getSlicerStatus({
      env: { DOTO_SLICER_PATH: '/opt/bs/bambu-studio' },
      platform: 'linux',
      exists: (p) => p === '/opt/bs/bambu-studio' || p === vendor('Flashforge'),
    });
    assert.equal(onlyFlashforge.status, 'available_without_target_profiles');
    assert.ok(onlyFlashforge.guidance.some((g) => g.includes('Snapmaker.json')));
    const ok = await getSlicerStatus({
      env: { DOTO_SLICER_PATH: '/opt/bs/bambu-studio' },
      platform: 'linux',
      exists: (p) => p === '/opt/bs/bambu-studio' || p === vendor('Flashforge') || p === vendor('Snapmaker'),
    });
    assert.equal(ok.status, 'available');
  });

  it('argv dùng cờ CLI thật của BambuStudio, không qua shell', () => {
    const args = buildSliceArgs({ input3mf: '/p/in.3mf', outputDir: '/p/out', settingsFiles: ['/p/m.json', '/p/p.json'], filamentFiles: ['/p/f1.json', '/p/f2.json'], plate: 1 });
    assert.deepEqual(args, [
      '--debug', '2', '--slice', '1', '--outputdir', '/p/out', '--export-3mf', 'sliced.gcode.3mf',
      '--load-settings', '/p/m.json;/p/p.json', '--load-filaments', '/p/f1.json;/p/f2.json', '/p/in.3mf',
    ]);
    assert.throws(() => buildSliceArgs({ input3mf: 'a', outputDir: 'b', settingsFiles: ['x;rm -rf'], filamentFiles: [] }));
  });

  it('chuẩn hoá mã thoát âm (POSIX / Windows)', () => {
    assert.equal(normalizeExitCode(254), -2);
    assert.equal(normalizeExitCode(4294967196), -100);
    assert.equal(normalizeExitCode(0), 0);
  });

  it('job: thành công, huỷ (kill đúng tiến trình con), timeout', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doto-slice-'));
    const captured: string[][] = [];
    const fake = ((_cmd: string, args: readonly string[], opts: object) => {
      captured.push([...args]);
      const script = args.includes('/slow.3mf') ? 'setTimeout(()=>{}, 60000)' : 'process.exit(0)';
      return spawn(process.execPath, ['-e', script], opts as never);
    }) as unknown as typeof spawn;
    const mgr = new SliceJobManager(fake);
    const wait = async (id: string) => {
      for (let i = 0; i < 200; i += 1) {
        const j = mgr.get(id);
        if (j && j.finishedAt) return j;
        await new Promise((r) => setTimeout(r, 25));
      }
      throw new Error('job không kết thúc');
    };
    try {
      const base = { executable: 'bambu-studio', projectId: 'p', settingsFiles: [], filamentFiles: [] };
      const ok = mgr.start({ ...base, input3mf: '/fast.3mf', outputDir: path.join(dir, 'a') });
      assert.equal((await wait(ok.jobId)).status, 'succeeded');
      assert.equal(mgr.get(ok.jobId)?.exitMeaning, 'CLI_SUCCESS');
      const slow = mgr.start({ ...base, input3mf: '/slow.3mf', outputDir: path.join(dir, 'b') });
      mgr.cancel(slow.jobId);
      assert.equal((await wait(slow.jobId)).status, 'cancelled');
      const timeout = mgr.start({ ...base, input3mf: '/slow.3mf', outputDir: path.join(dir, 'c'), timeoutMs: 100 });
      assert.equal((await wait(timeout.jobId)).status, 'timeout');
      assert.ok(captured.every((a) => a[0] === '--debug'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('slice thật bằng BambuStudio trên máy đích', { skip: 'KHÔNG CHẠY: cần sidecar BambuStudio build từ CI + máy in thật (hardware test)' }, () => {});
});

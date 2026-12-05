import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { crc32 } from 'node:zlib';
import { build3mf, rawZip } from './testing/fixtures';
import { createPrintingRouter } from './routes';

let server: Server;
let base = '';
let dir = '';

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doto-printing-'));
  const app = express();
  app.use('/api', createPrintingRouter({ baseDir: dir }));
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/printing`;
});

after(() => {
  server?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function upload(name: string, data: Uint8Array) {
  return fetch(`${base}/projects?fileName=${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: data,
  });
}

const postJson = (url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('API /api/printing', () => {
  it('danh sách máy đích + chi tiết', async () => {
    const r = await fetch(`${base}/targets`);
    const j = (await r.json()) as { targets: { id: string; toolheadCount: number }[] };
    assert.deepEqual(j.targets.map((t) => t.id), ['flashforge_creator_5', 'flashforge_creator_5_pro', 'snapmaker_u1']);
    assert.ok(j.targets.every((t) => t.toolheadCount === 4));
    assert.equal((await fetch(`${base}/targets/khong-co`)).status, 400);
    // Đầu phun theo từng máy: U1 có 0.2 mm, Creator 5 thì không
    assert.equal((await fetch(`${base}/targets/snapmaker_u1?nozzle=0.2`)).status, 200);
    assert.equal((await fetch(`${base}/targets/flashforge_creator_5?nozzle=0.2`)).status, 400);
  });

  it('tải lên → phân tích → toolmap → so sánh → chuyển đổi → tải báo cáo', async () => {
    const src = build3mf({ filaments: [{ color: '#FF0000', type: 'PLA' }, { color: '#0000FF', type: 'PETG' }] });
    const up = await upload('may A1.3mf', src);
    assert.equal(up.status, 201);
    const { project, analysis } = (await up.json()) as { project: { id: string }; analysis: { kind: string } };
    assert.equal(analysis.kind, 'bambu_project');

    const an = await fetch(`${base}/projects/${project.id}/analysis`);
    assert.equal(an.status, 200);

    const tm = await postJson(`${base}/projects/${project.id}/toolmap`, { targetId: 'flashforge_creator_5' });
    assert.equal(((await tm.json()) as { status: string }).status, 'ok');

    const cmp = await postJson(`${base}/projects/${project.id}/settings/compare`, {
      targetId: 'flashforge_creator_5',
      decisions: [{ key: 'travel_speed', action: 'override', value: '900' }],
    });
    const cj = (await cmp.json()) as { comparison: { rows: { key: string; target: unknown; status: string }[] } };
    const ts = cj.comparison.rows.find((r) => r.key === 'travel_speed');
    assert.deepEqual([ts?.target, ts?.status], ['600', 'clamped']);

    const conv = await postJson(`${base}/projects/${project.id}/convert`, { targetId: 'flashforge_creator_5_pro' });
    assert.equal(conv.status, 201);
    const cv = (await conv.json()) as { outputs: string[]; report: { geometryHashEqual: boolean } };
    assert.equal(cv.report.geometryHashEqual, true);
    const md = cv.outputs.find((o) => o.endsWith('.md'));
    const out3mf = cv.outputs.find((o) => o.endsWith('.3mf'));
    assert.ok(md && out3mf && cv.outputs.some((o) => o.startsWith('universal-preset-')));
    const dl = await fetch(`${base}/projects/${project.id}/outputs/${md}`);
    assert.equal(dl.status, 200);
    assert.match(await dl.text(), /Báo cáo tương thích/);

    // Cùng project → Snapmaker U1 (đầu phun 0.6): toolmap dùng filament @U1 0.6, file 3MF ghi nguồn profile Snapmaker
    const tmU1 = await postJson(`${base}/projects/${project.id}/toolmap`, { targetId: 'snapmaker_u1', nozzle: 0.6 });
    const tmU1j = (await tmU1.json()) as { status: string; tools: { targetFilamentProfile: string | null }[] };
    assert.equal(tmU1j.status, 'ok');
    assert.deepEqual(
      tmU1j.tools.map((t) => t.targetFilamentProfile).filter(Boolean),
      ['Generic PLA @U1 0.6 nozzle', 'Generic PETG @U1 0.6 nozzle']
    );
    const convU1 = await postJson(`${base}/projects/${project.id}/convert`, { targetId: 'snapmaker_u1', nozzle: 0.6 });
    assert.equal(convU1.status, 201);
    const cvU1 = (await convU1.json()) as { outputs: string[]; report: { geometryHashEqual: boolean } };
    assert.equal(cvU1.report.geometryHashEqual, true);
    const badNozzle = await postJson(`${base}/projects/${project.id}/convert`, { targetId: 'flashforge_creator_5', nozzle: 0.2 });
    assert.equal(badNozzle.status, 400);

    const hist = (await (await fetch(`${base}/projects`)).json()) as { projects: { id: string; outputs: string[] }[] };
    assert.ok(hist.projects.find((p) => p.id === project.id)?.outputs.includes(out3mf));

    // Slicer không có trong sandbox → 409 với trạng thái thật
    const sl = await postJson(`${base}/projects/${project.id}/slice`, { targetId: 'flashforge_creator_5_pro', convertedFile: out3mf });
    assert.equal(sl.status, 409);

    const prev = (await (await fetch(`${base}/projects/${project.id}/preview`)).json()) as { available: boolean };
    assert.equal(prev.available, true);
  });

  it('> 4 filament: chuyển đổi bị chặn (422) nhưng vẫn có báo cáo', async () => {
    const five = ['#1', '#2', '#3', '#4', '#5'].map((c) => ({ color: c, type: 'PLA' }));
    const up = await upload('nam-mau.3mf', build3mf({ filaments: five }));
    const { project } = (await up.json()) as { project: { id: string } };
    const conv = await postJson(`${base}/projects/${project.id}/convert`, { targetId: 'flashforge_creator_5' });
    assert.equal(conv.status, 422);
    const j = (await conv.json()) as { report: { verdict: string }; outputs: string[] };
    assert.equal(j.report.verdict, 'blocked');
    assert.ok(!j.outputs.some((o) => o.endsWith('.3mf')));
  });

  it('chặn path traversal và ID không hợp lệ', async () => {
    for (const bad of ['..%2F..%2Fetc', 'abc', '00000000-0000-0000-0000-00000000000g']) {
      const r = await fetch(`${base}/projects/${bad}/analysis`);
      assert.ok(r.status === 400 || r.status === 404, `${bad} → ${r.status}`);
    }
    const up = await upload('x.3mf', build3mf());
    const { project } = (await up.json()) as { project: { id: string } };
    for (const name of ['..%2Fproject.json', '.hidden', 'a%5Cb']) {
      const r = await fetch(`${base}/projects/${project.id}/outputs/${name}`);
      assert.equal(r.status, 400, name);
    }
  });

  it('từ chối file độc hại / sai định dạng, không tạo dự án', async () => {
    const before = ((await (await fetch(`${base}/projects`)).json()) as { projects: unknown[] }).projects.length;
    const slip = rawZip([{ name: '../../evil.txt', data: Buffer.from('x'), crc: crc32(Buffer.from('x')) }]);
    const r1 = await upload('evil.3mf', slip);
    assert.equal(r1.status, 400);
    const r2 = await upload('x.exe', new Uint8Array([1, 2, 3]));
    assert.equal(r2.status, 400);
    const r3 = await upload('notzip.3mf', new TextEncoder().encode('hello world'));
    assert.equal(r3.status, 400);
    const r4 = await fetch(`${base}/projects`, { method: 'POST', body: new Uint8Array([1]) });
    assert.equal(r4.status, 400);
    const afterCount = ((await (await fetch(`${base}/projects`)).json()) as { projects: unknown[] }).projects.length;
    assert.equal(afterCount, before);
  });

  it('tải STL lên', async () => {
    const stl = 'solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 10 0 0\nvertex 0 10 0\nendloop\nendfacet\nendsolid t\n';
    const r = await upload('tam giac.stl', new TextEncoder().encode(stl));
    assert.equal(r.status, 201);
    const j = (await r.json()) as { project: { kind: string }; analysis: { totals: { triangles: number } } };
    assert.equal(j.project.kind, 'stl');
    assert.equal(j.analysis.totals.triangles, 1);
  });

  it('kiểm tra G-code, tính giá, preset, slicer, thiết bị', async () => {
    const g = await fetch(`${base}/gcode/validate?targetId=flashforge_creator_5`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'T7\n' });
    assert.equal(((await g.json()) as { status: string }).status, 'fail');
    assert.equal((await fetch(`${base}/gcode/validate?targetId=x`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'G28' })).status, 400);

    const c = await postJson(`${base}/cost`, { filaments: [{ grams: 100, pricePerKg: 1000 }], printHours: 1, powerWatts: 0, electricityPricePerKwh: 0, machinePrice: 0, machineLifetimeHours: 0, maintenancePerHour: 0, laborHours: 0, laborRatePerHour: 0, failureRatePercent: 0, marginPercent: 0 });
    assert.equal(((await c.json()) as { price: number }).price, 100);

    const p = (await (await fetch(`${base}/presets?targetId=flashforge_creator_5`)).json()) as { presets: unknown[] };
    assert.equal(p.presets.length, 7);
    const bad = await postJson(`${base}/presets`, { name: 'x', targetId: 'flashforge_creator_5', baseFilamentProfile: 'Flashforge PLA Basic @FF C5', values: { nozzle_temperature: 400 } });
    assert.equal(bad.status, 400);

    const s = (await (await fetch(`${base}/slicer/status`)).json()) as { status: string };
    assert.ok(['unavailable', 'available', 'available_without_target_profiles'].includes(s.status));

    const devs = (await (await fetch(`${base}/devices`)).json()) as { adapters: { id: string }[] };
    assert.deepEqual(devs.adapters.map((a) => a.id), ['bambu', 'flashforge', 'snapmaker']);
    const notApproved = await postJson(`${base}/devices/flashforge/actions`, { printerId: 'c5', action: 'start_print' });
    assert.equal(notApproved.status, 403);
    const first = await postJson(`${base}/devices/flashforge/actions`, { printerId: 'c5', action: 'start_print', approved: true });
    assert.equal(first.status, 202);
    assert.equal(((await first.json()) as { status: string }).status, 'planned');
    const second = await postJson(`${base}/devices/flashforge/actions`, { printerId: 'c5', action: 'start_print', approved: true });
    assert.equal(second.status, 409);
  });
});

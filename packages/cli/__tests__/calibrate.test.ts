import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { run } from '../src/cli';
import * as menu from '../src/commands/menu';

test('calibrate runs an offline demo and writes an SVG camera preview', async () => {
  const root = mkdtempSync(join(tmpdir(), 'wg-calibration-'));
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  try {
    const path = join(root, 'preview.svg');
    await run(['calibrate', '--simulate', '--preview', path]);
    const report = JSON.parse(log.mock.calls[0][0]);
    expect(report.profile.converged).toBe(true);
    expect(report.beyondColorSettings).toHaveLength(3);
    const svg = readFileSync(path, 'utf8');
    expect(svg).toMatch(/^<svg.*>.*>Before<.*>After<.*<title>projector-3<\/title>/);
    expect(svg).toContain('fill="rgb(');
  } finally {
    log.mockRestore();
    rmSync(root, { recursive: true, force: true });
  }
});

test('calibrate has no live or implicit simulation mode', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  try {
    await run(['calibrate', '--help']);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^Usage: wavegrid calibrate --simulate/));
    await expect(run(['calibrate'])).rejects.toThrow('Only simulated calibration is available');
    await expect(run(['calibrate', '--simulate', '--live'])).rejects.toThrow('Only simulated calibration is available');
    expect(log).toHaveBeenCalledTimes(1);
  } finally {
    log.mockRestore();
  }
});

test('selecting calibration from the interactive menu runs the simulation', async () => {
  const tty = Object.getOwnPropertyDescriptor(process.stdin, 'isTTY');
  Object.defineProperty(process.stdin, 'isTTY', { configurable: true, value: true });
  const pick = jest.spyOn(menu, 'pickCommand').mockResolvedValue('calibrate');
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  try {
    await run([]);
    expect(pick).toHaveBeenCalledWith(expect.anything(), expect.arrayContaining([
      expect.objectContaining({ value: 'calibrate' })
    ]));
    expect(JSON.parse(log.mock.calls[0][0]).profile.converged).toBe(true);
  } finally {
    log.mockRestore();
    pick.mockRestore();
    if (tty) Object.defineProperty(process.stdin, 'isTTY', tty);
    else delete (process.stdin as Partial<typeof process.stdin>).isTTY;
  }
});

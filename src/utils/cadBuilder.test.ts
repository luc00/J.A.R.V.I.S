import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSpecBounds,
  DEFAULT_CAD_SPEC,
  exportSpecToBinaryStl,
  sanitizeCadSpec,
} from './cadBuilder';

test('sanitizeCadSpec recovers from malformed input and clamps bounds', () => {
  const spec = sanitizeCadSpec({
    name: 'Test Part',
    parts: [
      {
        id: 'p1',
        name: 'Huge Block',
        type: 'invalid_shape' as 'box',
        dimensions: [999, -5, Number.NaN],
        position: [400, -400, 12],
        rotation: [0, 45, 0],
        color: 'not-a-hex',
      },
    ],
  });
  assert.equal(spec.parts.length, 1);
  assert.equal(spec.parts[0].type, 'box');
  assert.equal(spec.parts[0].dimensions[0], 250);
  assert.equal(spec.parts[0].dimensions[1], 5);
  assert.equal(spec.parts[0].dimensions[2], 10);
  assert.equal(spec.parts[0].position[0], 200);
  assert.equal(spec.parts[0].position[1], -200);
  assert.equal(spec.parts[0].color, '#06b6d4');
});

test('sanitizeCadSpec provides fallback block when parts array is empty', () => {
  const spec = sanitizeCadSpec({ name: 'Empty', parts: [] });
  assert.equal(spec.parts.length, 1);
  assert.equal(spec.parts[0].name, 'Base Block');
});

test('computeSpecBounds calculates finite bounding dimensions', () => {
  const bounds = computeSpecBounds(DEFAULT_CAD_SPEC);
  assert.ok(bounds.maxDimension > 20);
  assert.equal(bounds.size.length, 3);
});

test('exportSpecToBinaryStl produces valid binary STL buffer', () => {
  const buf = exportSpecToBinaryStl(DEFAULT_CAD_SPEC);
  assert.ok(buf.byteLength > 84, 'STL must contain 80-byte header + 4-byte triangle count + triangles');
  const view = new DataView(buf);
  const triCount = view.getUint32(80, true);
  assert.ok(triCount > 0, 'STL must contain at least one triangle');
  assert.equal(buf.byteLength, 84 + triCount * 50);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PITCH_CURVE_MAX_HZ,
  PITCH_CURVE_MIN_HZ,
  buildPitchFrequencyModel,
  findNearestFrequencyPoint,
  formatFrequencyTick,
  normToDecibels,
} from './pitchCurveUtils';

test('buildPitchFrequencyModel produces identical baseline and shifted curves at 0 semitones', () => {
  const model = buildPitchFrequencyModel(0, 'female', 64);
  assert.equal(model.semitones, 0);
  assert.equal(model.baseHz, 210);
  assert.equal(model.shiftedHz, 210);
  assert.equal(model.deltaHz, 0);
  assert.equal(model.points.length, 64);

  for (const pt of model.points) {
    assert.ok(pt.freqHz >= PITCH_CURVE_MIN_HZ && pt.freqHz <= PITCH_CURVE_MAX_HZ);
    assert.equal(pt.baselineNorm, pt.shiftedNorm);
    assert.equal(pt.baselineDb, pt.shiftedDb);
  }
});

test('positive pitch shift moves fundamental and harmonic markers higher than baseline', () => {
  const deeper = buildPitchFrequencyModel(-4, 'male', 80);
  const natural = buildPitchFrequencyModel(0, 'male', 80);
  const brighter = buildPitchFrequencyModel(4, 'male', 80);

  assert.equal(natural.baseHz, 125);
  assert.ok(deeper.shiftedHz < natural.shiftedHz);
  assert.ok(brighter.shiftedHz > natural.shiftedHz);
  assert.ok(deeper.deltaHz < 0);
  assert.ok(brighter.deltaHz > 0);
  assert.ok(deeper.fundamentalMarker.shiftedHz < brighter.fundamentalMarker.shiftedHz);
  assert.equal(brighter.harmonicMarkers.length, 3);
  assert.ok(brighter.harmonicMarkers[1].shiftedHz > brighter.harmonicMarkers[0].shiftedHz);
});

test('pitch curve clamps out-of-range semitones and keeps normalized bounds valid', () => {
  const extremeLow = buildPitchFrequencyModel(-12, 'female', 48);
  const extremeHigh = buildPitchFrequencyModel(12, 'female', 48);

  assert.equal(extremeLow.semitones, -4);
  assert.equal(extremeHigh.semitones, 4);

  for (const pt of [...extremeLow.points, ...extremeHigh.points]) {
    assert.ok(pt.shiftedNorm >= 0.04 && pt.shiftedNorm <= 1);
    assert.ok(pt.baselineNorm >= 0.04 && pt.baselineNorm <= 1);
    assert.ok(pt.shiftedDb >= -24 && pt.shiftedDb <= 0);
  }
});

test('findNearestFrequencyPoint and formatFrequencyTick work cleanly for D3 hover & axes', () => {
  const model = buildPitchFrequencyModel(2, 'female', 96);
  const near500 = findNearestFrequencyPoint(model.points, 500);
  assert.ok(near500 !== null);
  assert.ok(Math.abs(near500.freqHz - 500) < 35);

  assert.equal(findNearestFrequencyPoint([], 500), null);
  assert.equal(formatFrequencyTick(250), '250');
  assert.equal(formatFrequencyTick(1000), '1k');
  assert.equal(formatFrequencyTick(2500), '2.5k');
  assert.equal(normToDecibels(1), 0);
});

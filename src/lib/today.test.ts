import { describe, expect, it } from 'vitest';
import { dayStatus, fuelRing, greeting, sessionRing, tonnageRing, waterGuideMl } from './today';

describe('today', () => {
  it('greets by local time', () => {
    const at = (hour: number) => greeting(new Date(2026, 11, 18, hour));
    expect([at(3), at(4), at(12), at(18)]).toEqual(['Good evening', 'Good morning', 'Good afternoon', 'Good evening']);
  });
  it('names the day', () => {
    expect(dayStatus({ session: null })).toBe('Rest day so far');
    expect(dayStatus({ session: { id: '1', name: 'Push A', in_progress: false } })).toBe('Training day · Push A');
    expect(dayStatus({ session: { id: '1', name: 'Push A', in_progress: true } })).toBe('In progress · Push A');
  });
  it('calculates the rings', () => {
    expect(sessionRing({ sets_done: 6, sets_planned: 8 }).percent).toBe(75);
    expect(sessionRing({ sets_done: 0, sets_planned: 0 }).percent).toBe(0);
    expect(tonnageRing({ volume_today_kg: 4500, usual_volume_kg: 5000 }).percent).toBe(90);
    expect(tonnageRing({ volume_today_kg: 9000, usual_volume_kg: 5000 }).percent).toBe(100);
    expect(tonnageRing({ volume_today_kg: 9000, usual_volume_kg: null }).percent).toBeNull();
    expect(fuelRing(2200, 2000).percent).toBe(110);
    expect(fuelRing(2200, null).percent).toBeNull();
  });
  it('bases the water guide on the body weight', () => {
    expect(waterGuideMl(80)).toBe(2800);
    expect(waterGuideMl(79.1)).toBe(2800);
    expect(waterGuideMl(null)).toBeNull();
  });
});

import { AppConfig } from '../types';

export interface TimelineSlot {
  type: 'lesson' | 'break';
  index: number; // 1-based (الدرس 1..6، الفرصة 1..5)
  name: string; // 'الدرس 1', 'الفرصة 1'
  durationMinutes: number;
  startSec: number; // seconds from 00:00:00 of the day
  endSec: number;
  startTimeFormatted: string; // e.g. "08:00 ص"
  endTimeFormatted: string;   // e.g. "08:45 ص"
}

export interface ActiveTimelineState {
  status: 'before_school' | 'in_lesson' | 'in_break' | 'after_school';
  currentTitle: string;
  activeSlot: TimelineSlot | null;
  slotIndex: number;
  remainingSeconds: number;
  totalDurationSeconds: number;
  isWarning: boolean; // within 60 seconds of end
  percentElapsed: number; // 0 to 100
  dayStartSec: number;
  dayEndSec: number;
  slots: TimelineSlot[];
}

export const formatTime12 = (totalMin: number): string => {
  let h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const period = h >= 12 ? 'م' : 'ص';
  h = h % 12;
  if (h === 0) h = 12;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')} ${period}`;
};

export const getLessonDuration = (config: Partial<AppConfig>, idx: number): number => {
  if (config.customLessonDurations && config.customLessonDurations[idx] !== undefined && Number(config.customLessonDurations[idx]) > 0) {
    return Number(config.customLessonDurations[idx]);
  }
  return Number(config.lessonDurationMinutes) || 45;
};

export const getBreakDuration = (config: Partial<AppConfig>, idx: number): number => {
  if (config.customBreakDurations && config.customBreakDurations[idx] !== undefined) {
    const n = Number(config.customBreakDurations[idx]);
    return Number.isFinite(n) ? Math.max(0, n) : (Number(config.breakDurationMinutes) || 0);
  }
  return Number(config.breakDurationMinutes) || 10;
};

export const buildSchoolTimeline = (config: Partial<AppConfig>): TimelineSlot[] => {
  const [startH, startM] = (config.schoolStartHour || '08:00').split(':').map(Number);
  let currentTotalMinutes = (startH || 8) * 60 + (startM || 0);
  const slots: TimelineSlot[] = [];

  for (let i = 1; i <= 6; i++) {
    const lDur = getLessonDuration(config, i - 1);
    const lessonStartMin = currentTotalMinutes;
    const lessonEndMin = currentTotalMinutes + lDur;

    slots.push({
      type: 'lesson',
      index: i,
      name: `الدرس ${i}`,
      durationMinutes: lDur,
      startSec: lessonStartMin * 60,
      endSec: lessonEndMin * 60,
      startTimeFormatted: formatTime12(lessonStartMin),
      endTimeFormatted: formatTime12(lessonEndMin)
    });

    currentTotalMinutes = lessonEndMin;

    // Break after lessons 1..5
    if (i < 6) {
      const bDur = getBreakDuration(config, i - 1);
      if (bDur > 0) {
        const breakStartMin = currentTotalMinutes;
        const breakEndMin = currentTotalMinutes + bDur;

        slots.push({
          type: 'break',
          index: i,
          name: `الفرصة ${i}`,
          durationMinutes: bDur,
          startSec: breakStartMin * 60,
          endSec: breakEndMin * 60,
          startTimeFormatted: formatTime12(breakStartMin),
          endTimeFormatted: formatTime12(breakEndMin)
        });

        currentTotalMinutes = breakEndMin;
      }
    }
  }

  return slots;
};

export const computeActiveTimelineState = (config: Partial<AppConfig>, now: Date = new Date()): ActiveTimelineState => {
  const slots = buildSchoolTimeline(config);
  const [startH, startM] = (config.schoolStartHour || '08:00').split(':').map(Number);
  const dayStartSec = (startH || 8) * 3600 + (startM || 0) * 60;
  const dayEndSec = slots.length > 0 ? slots[slots.length - 1].endSec : dayStartSec;

  const currentSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  if (currentSec < dayStartSec) {
    const rem = dayStartSec - currentSec;
    return {
      status: 'before_school',
      currentTitle: 'قبل بداية الدوام الرسمي',
      activeSlot: null,
      slotIndex: -1,
      remainingSeconds: rem,
      totalDurationSeconds: 3600,
      isWarning: false,
      percentElapsed: 0,
      dayStartSec,
      dayEndSec,
      slots
    };
  }

  if (currentSec >= dayEndSec) {
    return {
      status: 'after_school',
      currentTitle: 'انتهى الدوام الرسمي اليوم',
      activeSlot: null,
      slotIndex: slots.length,
      remainingSeconds: 0,
      totalDurationSeconds: 0,
      isWarning: false,
      percentElapsed: 100,
      dayStartSec,
      dayEndSec,
      slots
    };
  }

  for (let idx = 0; idx < slots.length; idx++) {
    const slot = slots[idx];
    if (currentSec >= slot.startSec && currentSec < slot.endSec) {
      const rem = slot.endSec - currentSec;
      const totalSec = slot.durationMinutes * 60;
      const isWarn = rem <= 60 && rem > 0;
      const pct = totalSec > 0 ? Math.max(0, Math.min(100, ((totalSec - rem) / totalSec) * 100)) : 0;

      return {
        status: slot.type === 'lesson' ? 'in_lesson' : 'in_break',
        currentTitle: slot.type === 'lesson' ? `الدرس ${slot.index}` : `الفرصة ${slot.index} (${slot.durationMinutes} د)`,
        activeSlot: slot,
        slotIndex: idx,
        remainingSeconds: rem,
        totalDurationSeconds: totalSec,
        isWarning: isWarn,
        percentElapsed: pct,
        dayStartSec,
        dayEndSec,
        slots
      };
    }
  }

  return {
    status: 'after_school',
    currentTitle: 'انتهى الدوام الرسمي اليوم',
    activeSlot: null,
    slotIndex: slots.length,
    remainingSeconds: 0,
    totalDurationSeconds: 0,
    isWarning: false,
    percentElapsed: 100,
    dayStartSec,
    dayEndSec,
    slots
  };
};
